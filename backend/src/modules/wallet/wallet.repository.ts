import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import type { Pool } from 'mysql2/promise';
import { BalanceLimitError, InsufficientBalanceError } from '../../common/errors';
import { DbSession } from '../../config/db';
import type { IDbSession, IWalletRepository, WalletRecord } from './wallet.types';

type WalletRow = RowDataPacket & {
  id: number | string;
  name: string;
  balance: string;
  created_at: Date | string;
};

export class WalletRepository implements IWalletRepository {
  /** Keeps the pool used for wallet queries and transactions. */
  constructor(private readonly pool: Pool) {}

  /** Runs work in one database transaction and always releases the connection. */
  async runInTransaction<T>(work: (session: IDbSession) => Promise<T>): Promise<T> {
    const connection = await this.pool.getConnection();
    const session = new DbSession(connection);
    try {
      await connection.beginTransaction();
      const result = await work(session);
      await connection.commit();
      return result;
    } catch (err) {
      try {
        await connection.rollback();
      } catch (rollbackErr) {
        console.error(rollbackErr);
      }
      if (isCheckViolation(err)) throw new InsufficientBalanceError();
      if (isOutOfRange(err)) throw new BalanceLimitError();
      throw err;
    } finally {
      connection.release();
    }
  }

  /**
   * Inserts a wallet row and returns its id, or null when the Idempotency-Key is taken.
   * A concurrent insert with the same key waits on the unique index until the first
   * transaction commits (then this returns null) or rolls back (then this insert wins).
   */
  async insert(session: IDbSession, name: string, balance: string, idempotencyKey?: string): Promise<string | null> {
    try {
      const [result] = await this.connection(session).query<ResultSetHeader>(
        'INSERT INTO wallets (name, balance, idempotency_key) VALUES (?, ?, ?)',
        [name, balance, idempotencyKey ?? null],
      );
      return String(result.insertId);
    } catch (err) {
      if (idempotencyKey && isDuplicateKey(err)) return null;
      throw err;
    }
  }

  /**
   * Loads the wallet created with this Idempotency-Key. FOR SHARE reads the latest
   * committed row rather than this transaction's snapshot.
   */
  async findByIdempotencyKey(session: IDbSession, key: string): Promise<WalletRecord | null> {
    const [rows] = await this.connection(session).query<WalletRow[]>(
      'SELECT id, name, balance, created_at FROM wallets WHERE idempotency_key = ? FOR SHARE',
      [key],
    );
    return rows[0] ? mapWallet(rows[0]) : null;
  }

  /** Loads one wallet by id, or null when it does not exist. */
  async findById(id: string): Promise<WalletRecord | null> {
    const [rows] = await this.pool.query<WalletRow[]>(
      'SELECT id, name, balance, created_at FROM wallets WHERE id = ?',
      [id],
    );
    return rows[0] ? mapWallet(rows[0]) : null;
  }

  /** Loads a wallet on the same connection that just inserted it. */
  async findInSession(session: IDbSession, id: string): Promise<WalletRecord | null> {
    const [rows] = await this.connection(session).query<WalletRow[]>(
      'SELECT id, name, balance, created_at FROM wallets WHERE id = ?',
      [id],
    );
    return rows[0] ? mapWallet(rows[0]) : null;
  }

  /** Locks the wallet row and returns its balance so concurrent debits wait. */
  async lockBalance(session: IDbSession, id: string): Promise<string | null> {
    const [rows] = await this.connection(session).query<RowDataPacket[]>(
      'SELECT balance FROM wallets WHERE id = ? FOR UPDATE',
      [id],
    );
    if (rows.length === 0) return null;
    return String(rows[0].balance);
  }

  /** Saves the new wallet balance. */
  async updateBalance(session: IDbSession, id: string, balance: string): Promise<void> {
    await this.connection(session).query('UPDATE wallets SET balance = ? WHERE id = ?', [balance, id]);
  }

  /** Returns the MySQL connection hidden inside a session. */
  private connection(session: IDbSession): DbSession['connection'] {
    if (!(session instanceof DbSession)) throw new Error('Expected a database session');
    return session.connection;
  }
}

/** Maps a wallets table row to a wallet record. */
function mapWallet(row: WalletRow): WalletRecord {
  return {
    id: String(row.id),
    name: row.name,
    balance: String(row.balance),
    createdAt: row.created_at,
  };
}

/** Detects MySQL rejecting a value too large for its DECIMAL column. Backstop for the balance cap. */
function isOutOfRange(err: unknown): boolean {
  const mysqlErr = err as { code?: string; errno?: number };
  return mysqlErr.code === 'ER_WARN_DATA_OUT_OF_RANGE' || mysqlErr.errno === 1264;
}

/** Detects MySQL's duplicate unique key error. */
function isDuplicateKey(err: unknown): boolean {
  const mysqlErr = err as { code?: string; errno?: number };
  return mysqlErr.code === 'ER_DUP_ENTRY' || mysqlErr.errno === 1062;
}

/** Detects MySQL's CHECK constraint failure, used when a balance would go negative. */
function isCheckViolation(err: unknown): boolean {
  const mysqlErr = err as { code?: string; errno?: number };
  return mysqlErr.code === 'ER_CHECK_CONSTRAINT_VIOLATED' || mysqlErr.errno === 3819;
}
