import type { Pool as CallbackPool, RowDataPacket } from 'mysql2';
import type { Pool, ResultSetHeader } from 'mysql2/promise';
import { DbSession } from '../../config/db';
import type {
  IDbSession,
  ITransactionRepository,
  ListTransactionsQuery,
  NewTransaction,
  TransactionRecord,
} from './transaction.types';

const SORT_COLUMNS = {
  date: 'created_at',
  amount: 'amount',
} as const;

type TransactionRow = RowDataPacket & {
  id: number | string;
  wallet_id: number | string;
  amount: string;
  balance: string;
  description: string;
  created_at: Date | string;
  type: 'CREDIT' | 'DEBIT';
};

export class TransactionRepository implements ITransactionRepository {
  /** Keeps the promise pool for queries and the callback pool for streaming. */
  constructor(
    private readonly pool: Pool,
    private readonly rawPool: CallbackPool,
  ) {}

  /** Inserts one ledger row and returns its id. */
  async insert(session: IDbSession, input: NewTransaction): Promise<string> {
    const [result] = await this.connection(session).query<ResultSetHeader>(
      `INSERT INTO transactions (wallet_id, amount, balance, description, type)
       VALUES (?, ?, ?, ?, ?)`,
      [input.walletId, input.amount, input.balance, input.description, input.type],
    );
    return String(result.insertId);
  }

  /** Counts every transaction for a wallet, for the pagination header. */
  async countByWallet(walletId: string): Promise<number> {
    const [rows] = await this.pool.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS total FROM transactions WHERE wallet_id = ?',
      [walletId],
    );
    return Number(rows[0].total);
  }

  /** Returns one page of transactions, sorted only by the whitelisted column. */
  async listByWallet(query: ListTransactionsQuery): Promise<TransactionRecord[]> {
    const column = SORT_COLUMNS[query.sortBy];
    const order = query.order === 'ASC' ? 'ASC' : 'DESC';
    const [rows] = await this.pool.query<TransactionRow[]>(
      `SELECT id, wallet_id, amount, balance, description, created_at, type
       FROM transactions
       WHERE wallet_id = ?
       ORDER BY ${column} ${order}, id DESC
       LIMIT ? OFFSET ?`,
      [query.walletId, query.limit, query.skip],
    );
    return rows.map(mapTransaction);
  }

  /** Streams every transaction for a wallet, oldest first, for the CSV export. */
  streamByWallet(walletId: string) {
    return this.rawPool
      .query(
        `SELECT created_at, description, type, amount, balance
         FROM transactions
         WHERE wallet_id = ?
         ORDER BY created_at ASC, id ASC`,
        [walletId],
      )
      .stream();
  }

  /** Returns the MySQL connection hidden inside a session. */
  private connection(session: IDbSession): DbSession['connection'] {
    if (!(session instanceof DbSession)) throw new Error('Expected a database session');
    return session.connection;
  }
}

/** Maps a transactions table row to a transaction record. */
function mapTransaction(row: TransactionRow): TransactionRecord {
  return {
    id: String(row.id),
    walletId: String(row.wallet_id),
    amount: String(row.amount),
    balance: String(row.balance),
    description: row.description,
    createdAt: row.created_at,
    type: row.type,
  };
}
