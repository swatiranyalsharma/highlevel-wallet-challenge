import type { Readable } from 'stream';
import { NotFoundError } from '../../common/errors';
import { Money } from '../../common/money';
import { csvEscape, csvText } from '../../common/utils/csv';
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
      this.transactions.countByWallet(query.walletId, query.from, query.to),
      this.transactions.listByWallet(query),
    ]);
    return {
      total,
      transactions: records.map(toTransactionResponse),
    };
  }

  /** Opens a filtered CSV stream and names the file with the wallet and the current time. */
  async openExport(walletId: string, from?: Date, to?: Date): Promise<{ stream: Readable; filename: string }> {
    const wallet = await this.wallets.findById(walletId);
    if (!wallet) throw new NotFoundError();
    return {
      stream: this.transactions.streamByWallet(walletId, from, to),
      filename: `${fileStem(wallet.name)}_${fileStamp(new Date())}.csv`,
    };
  }

  /** Returns the CSV column header line. */
  csvHeader(): string {
    return 'Date,Description,Type,Amount,Balance\n';
  }

  /** Formats one transaction as a CSV line with 4-decimal amounts. */
  toCsvLine(row: TransactionCsvRow): string {
    const cells = [
      toIso(row.created_at),
      csvText(String(row.description)),
      String(row.type),
      Money.fromDatabase(row.amount).toFixed(),
      Money.fromDatabase(row.balance).toFixed(),
    ];
    return cells.map(csvEscape).join(',') + '\n';
  }
}

/** Turns a wallet name into a safe file stem. */
function fileStem(name: string): string {
  const stem = name.trim().replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return stem || 'transactions';
}

/** Formats the local time used as the CSV filename postfix. */
function fileStamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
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
