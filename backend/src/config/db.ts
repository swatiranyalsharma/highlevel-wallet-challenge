import mysql from 'mysql2';
import type { Pool as CallbackPool } from 'mysql2';
import type { Pool, PoolConnection, PoolOptions } from 'mysql2/promise';
import type { IDbSession } from '../types';
import { env } from './env';

const options: PoolOptions = {
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  // Read and write dates as UTC. The session time zone is pinned to UTC below,
  // so dates are correct whatever time zone the Mac, Railway or MySQL runs in.
  timezone: 'Z',
  decimalNumbers: false,
  connectionLimit: 10,
  waitForConnections: true,
  charset: 'utf8mb4',
  ssl: env.db.ssl ? { rejectUnauthorized: false } : undefined,
};

export const rawPool: CallbackPool = mysql.createPool(options);

// Pin every pooled connection's session to UTC so CURRENT_TIMESTAMP and the
// mysql2 date parsing above agree on one clock.
rawPool.on('connection', (connection) => {
  connection.query("SET time_zone = '+00:00'");
});
export const pool: Pool = rawPool.promise();

export class DbSession implements IDbSession {
  readonly brand = 'db-session' as const;

  /** Holds one pooled connection for the repositories. */
  constructor(readonly connection: Pool | PoolConnection) {}
}
