import type { Readable } from 'stream';
import { NotFoundError } from '../../common/errors';
import { Money } from '../../common/money';
import { csvEscape } from '../../common/utils/csv';
import { toIso } from '../../common/utils/date';
import type { IWalletRepository } from '../wallet/wallet.types';
import type {
  ITransactionRepository,
  ListTransactionsQuery,
  ListTransactionsResult,
  TransactionCsvRow,
  TransactionRecord,
  TransactionResponse,
} from './transaction.types';

export class TransactionService {
  /** Receives the transaction repository and the wallet repository for existence checks. */
  constructor(
    private readonly transactions: ITransactionRepository,
    private readonly wallets: IWalletRepository,
  ) {}

  /** Lists one page of transactions after confirming the wallet exists. */
  async list(query: ListTransactionsQuery): Promise<ListTransactionsResult> {
    const wallet = await this.wallets.findById(query.walletId);
    if (!wallet) throw new NotFoundError();
    const [total, records] = await Promise.all([
      this.transactions.countByWallet(query.walletId),
      this.transactions.listByWallet(query),
    ]);
    return {
      total,
      transactions: records.map(toTransactionResponse),
    };
  }

  /** Opens a row stream for CSV export, or 404 when the wallet is missing. */
  async openExport(walletId: string): Promise<Readable> {
    const wallet = await this.wallets.findById(walletId);
    if (!wallet) throw new NotFoundError();
    return this.transactions.streamByWallet(walletId);
  }

  /** Returns the CSV column header line. */
  csvHeader(): string {
    return 'Date,Description,Type,Amount,Balance\n';
  }

  /** Formats one transaction as a CSV line with 4-decimal amounts. */
  toCsvLine(row: TransactionCsvRow): string {
    const cells = [
      toIso(row.created_at),
      String(row.description),
      String(row.type),
      Money.fromDatabase(row.amount).toFixed(),
      Money.fromDatabase(row.balance).toFixed(),
    ];
    return cells.map(csvEscape).join(',') + '\n';
  }
}

/** Turns a stored transaction into the API response shape. */
function toTransactionResponse(record: TransactionRecord): TransactionResponse {
  return {
    id: record.id,
    walletId: record.walletId,
    amount: Money.fromDatabase(record.amount).toNumber(),
    balance: Money.fromDatabase(record.balance).toNumber(),
    description: record.description,
    date: toIso(record.createdAt),
    type: record.type,
  };
}
