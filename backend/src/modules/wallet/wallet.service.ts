import { BalanceLimitError, HttpError, NotFoundError, InsufficientBalanceError } from '../../common/errors';
import { Money } from '../../common/money';
import { toIso } from '../../common/utils/date';
import { parseDescription, parseName } from '../../common/utils/validate';
import type { ITransactionRepository } from '../transaction/transaction.types';
import type { IWalletRepository, SetupResponse, TransactResponse, WalletRecord, WalletResponse } from './wallet.types';

export class WalletService {
  /** Receives the wallet and transaction repositories. */
  constructor(
    private readonly wallets: IWalletRepository,
    private readonly transactions: ITransactionRepository,
  ) {}

  /** Creates a wallet and its Setup credit in one transaction. */
  async setup(nameInput: unknown, balanceInput: unknown): Promise<SetupResponse> {
    const name = parseName(nameInput);
    const balance = balanceInput === undefined
      ? Money.zero()
      : Money.parse(balanceInput, { allowZero: true, allowNegative: false, field: 'balance' });
    const stored = balance.toFixed();

    return this.wallets.runInTransaction(async (session) => {
      const id = await this.wallets.insert(session, name, stored);
      const transactionId = await this.transactions.insert(session, {
        walletId: id,
        amount: stored,
        balance: stored,
        description: 'Setup',
        type: 'CREDIT',
      });
      const record = await this.wallets.findInSession(session, id);
      if (!record) throw new HttpError(500, 'Internal server error');
      return { ...toWalletResponse(record), transactionId };
    });
  }

  /** Credits or debits a locked wallet and records the transaction. */
  async transact(walletId: string, amountInput: unknown, descriptionInput: unknown): Promise<TransactResponse> {
    const amount = Money.parse(amountInput, { field: 'amount' });
    const description = parseDescription(descriptionInput);

    return this.wallets.runInTransaction(async (session) => {
      const locked = await this.wallets.lockBalance(session, walletId);
      if (locked === null) throw new NotFoundError();
      const next = Money.fromDatabase(locked).add(amount);
      if (next.isNegative()) throw new InsufficientBalanceError();
      // Only credits are capped, so a wallet above the limit can always be debited back down.
      if (amount.isPositive() && next.isGreaterThan(Money.maxBalance())) throw new BalanceLimitError();
      await this.wallets.updateBalance(session, walletId, next.toFixed());
      const transactionId = await this.transactions.insert(session, {
        walletId,
        amount: amount.toFixed(),
        balance: next.toFixed(),
        description,
        type: amount.isPositive() ? 'CREDIT' : 'DEBIT',
      });
      return { balance: next.toNumber(), transactionId };
    });
  }

  /** Returns one wallet, or 404 when the id is missing. */
  async getById(id: string): Promise<WalletResponse> {
    const record = await this.wallets.findById(id);
    if (!record) throw new NotFoundError();
    return toWalletResponse(record);
  }
}

/** Turns a stored wallet into the API response shape. */
function toWalletResponse(record: WalletRecord): WalletResponse {
  return {
    id: record.id,
    balance: Money.fromDatabase(record.balance).toNumber(),
    name: record.name,
    date: toIso(record.createdAt),
  };
}
