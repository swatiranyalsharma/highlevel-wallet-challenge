import { randomUUID } from 'crypto';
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

/** Resolves a wallet's public UUID to its internal key. Uses the unique index, so MySQL evaluates it once. */
const WALLET_KEY = '(SELECT id FROM wallets WHERE public_id = ?)';

/** Transaction columns as the API sees them: the public UUID is returned as id. */
// ORDER BY must say transactions.id: a bare id would resolve to this alias, the random UUID.
const TRANSACTION_COLUMNS = 'public_id AS id, amount, balance, description, created_at, type';

type TransactionRow = RowDataPacket & {
  id: string;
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

  /** Inserts one ledger row and returns its public id. */
  async insert(session: IDbSession, input: NewTransaction): Promise<string> {
    const publicId = randomUUID();
    const [result] = await this.connection(session).query<ResultSetHeader>(
      `INSERT INTO transactions (public_id, wallet_id, amount, balance, description, type, idempotency_key)
       SELECT ?, id, ?, ?, ?, ?, ? FROM wallets WHERE public_id = ?`,
      [publicId, input.amount, input.balance, input.description, input.type, input.idempotencyKey ?? null, input.walletId],
    );
    if (result.affectedRows !== 1) throw new Error(`Wallet ${input.walletId} missing while inserting a transaction`);
    return publicId;
  }

  /**
   * Loads the wallet's transaction created with this Idempotency-Key. FOR SHARE reads
   * the latest committed row rather than this transaction's snapshot.
   */
  async findByIdempotencyKey(session: IDbSession, walletId: string, key: string): Promise<TransactionRecord | null> {
    const [rows] = await this.connection(session).query<TransactionRow[]>(
      `SELECT ${TRANSACTION_COLUMNS}
       FROM transactions
       WHERE wallet_id = ${WALLET_KEY} AND idempotency_key = ?
       FOR SHARE`,
      [walletId, key],
    );
    return rows[0] ? mapTransaction(rows[0], walletId) : null;
  }

  /** Loads a wallet's first transaction (the Setup credit), reading the latest committed row. */
  async findFirstByWallet(session: IDbSession, walletId: string): Promise<TransactionRecord | null> {
    const [rows] = await this.connection(session).query<TransactionRow[]>(
      `SELECT ${TRANSACTION_COLUMNS}
       FROM transactions
       WHERE wallet_id = ${WALLET_KEY}
       ORDER BY transactions.id ASC
       LIMIT 1
       FOR SHARE`,
      [walletId],
    );
    return rows[0] ? mapTransaction(rows[0], walletId) : null;
  }

  /** Counts transactions for a wallet, optionally inside a datetime range. */
  async countByWallet(walletId: string, from?: Date, to?: Date): Promise<number> {
    const range = dateSql(from, to);
    const [rows] = await this.pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM transactions WHERE wallet_id = ${WALLET_KEY}${range.sql}`,
      [walletId, ...range.params],
    );
    return Number(rows[0].total);
  }

  /**
   * Returns one page of transactions, sorted only by the whitelisted column.
   * The id tie-breaker follows the same direction so MySQL can read the
   * (wallet_id, column, id) index in order instead of sorting the rows.
   */
  async listByWallet(query: ListTransactionsQuery): Promise<TransactionRecord[]> {
    const column = SORT_COLUMNS[query.sortBy];
    const order = query.order === 'ASC' ? 'ASC' : 'DESC';
    const range = dateSql(query.from, query.to);
    const [rows] = await this.pool.query<TransactionRow[]>(
      `SELECT ${TRANSACTION_COLUMNS}
       FROM transactions
       WHERE wallet_id = ${WALLET_KEY}${range.sql}
       ORDER BY ${column} ${order}, transactions.id ${order}
       LIMIT ? OFFSET ?`,
      [query.walletId, ...range.params, query.limit, query.skip],
    );
    return rows.map((row) => mapTransaction(row, query.walletId));
  }

  /** Streams matching transactions for a wallet, oldest first, for the CSV export. */
  streamByWallet(walletId: string, from?: Date, to?: Date) {
    const range = dateSql(from, to);
    return this.rawPool
      .query(
        `SELECT created_at, description, type, amount, balance
         FROM transactions
         WHERE wallet_id = ${WALLET_KEY}${range.sql}
         ORDER BY created_at ASC, id ASC`,
        [walletId, ...range.params],
      )
      .stream();
  }

  /** Returns the MySQL connection hidden inside a session. */
  private connection(session: IDbSession): DbSession['connection'] {
    if (!(session instanceof DbSession)) throw new Error('Expected a database session');
    return session.connection;
  }
}

/** Builds the optional created_at bounds. Values stay bound parameters. */
function dateSql(from?: Date, to?: Date): { sql: string; params: Date[] } {
  const sql: string[] = [];
  const params: Date[] = [];
  if (from) {
    sql.push('created_at >= ?');
    params.push(from);
  }
  if (to) {
    sql.push('created_at <= ?');
    params.push(to);
  }
  return { sql: sql.length ? ` AND ${sql.join(' AND ')}` : '', params };
}

/** Maps a transactions table row to a transaction record. Every query is scoped to one wallet, so its id is passed in. */
function mapTransaction(row: TransactionRow, walletId: string): TransactionRecord {
  return {
    id: row.id,
    walletId,
    amount: String(row.amount),
    balance: String(row.balance),
    description: row.description,
    createdAt: row.created_at,
    type: row.type,
  };
}
