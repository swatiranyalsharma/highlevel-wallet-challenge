import fs from 'fs';
import path from 'path';
import type { RowDataPacket } from 'mysql2';
import { pool } from './db';
import { env } from './env';

/** Finds schema.sql from a local checkout or the Docker image. */
function schemaFile(): string {
  const candidates = [
    path.resolve(__dirname, '../../../schema.sql'),
    path.resolve(__dirname, '../../schema.sql'),
    '/schema.sql',
  ];
  const found = candidates.find((candidate) => fs.existsSync(candidate));
  if (!found) {
    throw new Error('schema.sql was not found');
  }
  return found;
}

const KEY_COLUMN = 'idempotency_key VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL';

/**
 * Adds the Idempotency-Key columns to databases created before they existed.
 * CREATE TABLE IF NOT EXISTS skips existing tables, and MySQL has no ADD COLUMN IF NOT EXISTS.
 */
async function addIdempotencyColumns(): Promise<void> {
  const migrations = [
    {
      table: 'wallets',
      sql: `ALTER TABLE wallets ADD COLUMN ${KEY_COLUMN},
            ADD UNIQUE KEY uq_wallets_idempotency_key (idempotency_key)`,
    },
    {
      table: 'transactions',
      sql: `ALTER TABLE transactions ADD COLUMN ${KEY_COLUMN},
            ADD UNIQUE KEY uq_transactions_wallet_idempotency_key (wallet_id, idempotency_key)`,
    },
  ];
  for (const { table, sql } of migrations) {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT 1 FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'idempotency_key'`,
      [table],
    );
    if (rows.length === 0) await pool.query(sql);
  }
}

/** Creates the wallet tables from schema.sql. Safe to run more than once. */
export async function applySchema(): Promise<void> {
  const schemaPath = schemaFile();
  const statements = fs
    .readFileSync(schemaPath, 'utf8')
    .split(';')
    .map((statement) => statement.replace(/--.*$/gm, '').trim())
    .filter((statement) => statement && !/^CREATE DATABASE/i.test(statement) && !/^USE\b/i.test(statement));

  for (const statement of statements) {
    await pool.query(statement);
  }
  await addIdempotencyColumns();
  console.log(`Schema ready on ${env.db.host}/${env.db.database}`);
}
