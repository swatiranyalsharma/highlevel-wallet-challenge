import {
  BalanceLimitError,
  IdempotencyConflictError,
  InsufficientBalanceError,
  NotFoundError,
  UsernameTakenError,
} from '../../common/errors';
import { Money } from '../../common/money';
import { toIso } from '../../common/utils/date';
import { parseDescription, parseName } from '../../common/utils/validate';
import type { IOutboxRepository } from '../events/events.types';
import type { ITransactionRepository } from '../transaction/transaction.types';
import type {
  Idempotent,
  IDbSession,
  IWalletRepository,
  SetupInput,
  SetupResponse,
  TransactInput,
  TransactResponse,
  WalletRecord,
  WalletResponse,
} from './wallet.types';

export class WalletService {
  /** Receives the wallet, transaction and outbox repositories. */
  constructor(
    private readonly wallets: IWalletRepository,
    private readonly transactions: ITransactionRepository,
    private readonly outbox: IOutboxRepository,
  ) {}

  /**
   * Creates a wallet with its Setup credit. A repeated Idempotency-Key replays the first response;
   * a taken username without that wallet's key is 409. Every step runs in one database transaction.
   */
  async setup(nameInput: unknown, balanceInput: unknown, idempotencyKey?: string): Promise<Idempotent<SetupResponse>> {
    const input: SetupInput = { name: parseName(nameInput), balance: parseOpeningBalance(balanceInput), idempotencyKey };

    return this.wallets.runInTransaction(async (session) => {
      const walletId = await this.wallets.insert(session, input.name, input.balance.toFixed(), input.idempotencyKey);
      if (walletId !== null) return { result: await this.createSetupCredit(session, walletId, input.balance), replayed: false };
      // insert returns null when the username or the Idempotency-Key already belongs to a committed wallet.
      // Only the key proves this is a retry: a username alone would hand any caller that wallet's id.
      const existing = input.idempotencyKey ? await this.wallets.findByIdempotencyKey(session, input.idempotencyKey) : null;
      if (!existing) throw new UsernameTakenError();
      return { result: await this.replaySetup(session, existing, input), replayed: true };
    });
  }

  /**
   * Credits or debits a wallet, or replays the first response for a repeated Idempotency-Key.
   * Every step runs in one database transaction.
   */
  async transact(
    walletId: string,
    amountInput: unknown,
    descriptionInput: unknown,
    idempotencyKey?: string,
  ): Promise<Idempotent<TransactResponse>> {
    const input: TransactInput = {
      walletId,
      amount: Money.parse(amountInput, { field: 'amount' }),
      description: parseDescription(descriptionInput),
      idempotencyKey,
    };

    return this.wallets.runInTransaction(async (session) => {
      const balance = await this.lockWallet(session, walletId);
      const replay = await this.findTransactReplay(session, input);
      if (replay) return { result: replay, replayed: true };
      return { result: await this.applyTransaction(session, input, balance), replayed: false };
    });
  }

  /** Returns one wallet, or 404 when the id is missing. */
  async getById(id: string): Promise<WalletResponse> {
    const record = await this.wallets.findById(id);
    if (!record) throw new NotFoundError();
    return toWalletResponse(record);
  }

  /** Records the Setup credit for a new wallet and returns the setup response. */
  private async createSetupCredit(session: IDbSession, walletId: string, balance: Money): Promise<SetupResponse> {
    const transactionId = await this.transactions.insert(session, {
      walletId,
      amount: balance.toFixed(),
      balance: balance.toFixed(),
      description: 'Setup',
      type: 'CREDIT',
    });
    // Re-read for created_at, which MySQL sets.
    const wallet = await this.wallets.findInSession(session, walletId);
    if (!wallet) throw new Error(`Wallet ${walletId} missing right after insert`);
    // Same transaction as the wallet: the event exists only if the wallet committed.
    await this.outbox.add(session, {
      type: 'WalletCreated',
      aggregateId: walletId,
      payload: { walletId, name: wallet.name, balance: balance.toFixed(), transactionId },
    });
    return toSetupResponse(wallet, transactionId, balance);
  }

  /** Rebuilds the first setup response for the wallet created with this key, or 422 if the key was used with a different body. */
  private async replaySetup(session: IDbSession, wallet: WalletRecord, input: SetupInput): Promise<SetupResponse> {
    const setupTxn = await this.transactions.findFirstByWallet(session, wallet.id);
    if (!setupTxn) throw new Error(`Wallet ${wallet.id} has no Setup transaction`);
    const sameRequest = wallet.name === input.name && Money.fromDatabase(setupTxn.amount).equals(input.balance);
    if (!sameRequest) throw new IdempotencyConflictError();
    // The Setup row's balance, not the current one, so the replay matches the first response.
    return toSetupResponse(wallet, setupTxn.id, Money.fromDatabase(setupTxn.balance));
  }

  /**
   * Locks the wallet row and returns its balance, or 404. The lock makes requests for one
   * wallet run one at a time, so a retry with the same key waits for the first to commit.
   */
  private async lockWallet(session: IDbSession, walletId: string): Promise<Money> {
    const locked = await this.wallets.lockBalance(session, walletId);
    if (locked === null) throw new NotFoundError();
    return Money.fromDatabase(locked);
  }

  /** Returns the first response for this key, null when there is no earlier request, or 422 if the body differs. */
  private async findTransactReplay(session: IDbSession, input: TransactInput): Promise<TransactResponse | null> {
    if (!input.idempotencyKey) return null;
    const existing = await this.transactions.findByIdempotencyKey(session, input.walletId, input.idempotencyKey);
    if (!existing) return null;
    const sameRequest = Money.fromDatabase(existing.amount).equals(input.amount) && existing.description === input.description;
    if (!sameRequest) throw new IdempotencyConflictError();
    // The stored balance is the balance after that transaction, so the replay matches the first response.
    return { balance: Money.fromDatabase(existing.balance).toNumber(), transactionId: existing.id };
  }

  /** Saves the new balance and records the transaction row with its Idempotency-Key. */
  private async applyTransaction(session: IDbSession, input: TransactInput, balance: Money): Promise<TransactResponse> {
    const next = nextBalance(balance, input.amount);
    await this.wallets.updateBalance(session, input.walletId, next.toFixed());
    // The UNIQUE (wallet_id, idempotency_key) index is the backstop: a duplicate can never commit.
    const transactionId = await this.transactions.insert(session, {
      walletId: input.walletId,
      amount: input.amount.toFixed(),
      balance: next.toFixed(),
      description: input.description,
      type: input.amount.isPositive() ? 'CREDIT' : 'DEBIT',
      idempotencyKey: input.idempotencyKey,
    });
    // Same transaction as the balance update. A replay returns early above, so it emits nothing.
    await this.outbox.add(session, {
      type: 'TransactionCreated',
      aggregateId: input.walletId,
      payload: {
        transactionId,
        walletId: input.walletId,
        amount: input.amount.toFixed(),
        balance: next.toFixed(),
        type: input.amount.isPositive() ? 'CREDIT' : 'DEBIT',
        description: input.description,
      },
    });
    return { balance: next.toNumber(), transactionId };
  }
}

/** Parses the optional opening balance: missing means 0, negative is rejected. */
function parseOpeningBalance(input: unknown): Money {
  if (input === undefined) return Money.zero();
  return Money.parse(input, { allowZero: true, allowNegative: false, field: 'balance' });
}

/** Adds amount to balance, rejecting a negative result or a credit above the balance cap. */
function nextBalance(balance: Money, amount: Money): Money {
  const next = balance.add(amount);
  if (next.isNegative()) throw new InsufficientBalanceError();
  // Only credits are capped, so a wallet above the limit can always be debited back down.
  if (amount.isPositive() && next.isGreaterThan(Money.maxBalance())) throw new BalanceLimitError();
  return next;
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

/** Builds the setup response from the wallet, its Setup transaction id, and the balance right after setup. */
function toSetupResponse(wallet: WalletRecord, transactionId: string, balance: Money): SetupResponse {
  return { ...toWalletResponse(wallet), balance: balance.toNumber(), transactionId };
}
