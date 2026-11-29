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
  // CURRENT_TIMESTAMP is stored in local time. 'Z' would read that clock as UTC.
  timezone: 'local',
  decimalNumbers: false,
  connectionLimit: 10,
  waitForConnections: true,
  charset: 'utf8mb4',
  ssl: env.db.ssl ? { rejectUnauthorized: false } : undefined,
};

export const rawPool: CallbackPool = mysql.createPool(options);
export const pool: Pool = rawPool.promise();

export class DbSession implements IDbSession {
  readonly brand = 'db-session' as const;

  /** Holds one pooled connection for the repositories. */
  constructor(readonly connection: Pool | PoolConnection) {}
}
