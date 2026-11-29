import { randomUUID } from 'crypto';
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

/**
 * Adds the public_id column to databases created before it existed and fills existing rows
 * with random UUIDs, then makes it NOT NULL and UNIQUE like schema.sql.
 */
async function addPublicIds(): Promise<void> {
  for (const table of ['wallets', 'transactions']) {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT 1 FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'public_id'`,
      [table],
    );
    if (rows.length > 0) continue;
    await pool.query(`ALTER TABLE ${table} ADD COLUMN public_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER id`);
    // Random v4 UUIDs from Node. MySQL's UUID() is time-based and partly guessable.
    const [existing] = await pool.query<RowDataPacket[]>(`SELECT id FROM ${table}`);
    for (const row of existing) {
      await pool.query(`UPDATE ${table} SET public_id = ? WHERE id = ?`, [randomUUID(), row.id]);
    }
    await pool.query(
      `ALTER TABLE ${table} MODIFY public_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
       ADD UNIQUE KEY uq_${table}_public_id (public_id)`,
    );
  }
}

/**
 * Makes wallet names unique on databases created before uq_wallets_name existed.
 * Earlier duplicates block the index, so the oldest wallet keeps its name and each later one
 * gets "-" plus the first 8 characters of its public id (still within 100 characters).
 */
async function addUniqueNames(): Promise<void> {
  const [index] = await pool.query<RowDataPacket[]>(
    `SELECT 1 FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'wallets' AND INDEX_NAME = 'uq_wallets_name'`,
  );
  if (index.length > 0) return;
  // Compared with the column's collation, the same rule the unique index will use.
  const [duplicates] = await pool.query<RowDataPacket[]>(
    `SELECT w.id, w.name, w.public_id FROM wallets w
     WHERE EXISTS (SELECT 1 FROM wallets older WHERE older.name = w.name AND older.id < w.id)`,
  );
  for (const row of duplicates) {
    const renamed = `${String(row.name).slice(0, 91)}-${String(row.public_id).slice(0, 8)}`;
    await pool.query('UPDATE wallets SET name = ? WHERE id = ?', [renamed, row.id]);
  }
  if (duplicates.length > 0) console.log(`Renamed ${duplicates.length} duplicate wallet name(s) before adding uq_wallets_name`);
  await pool.query('ALTER TABLE wallets ADD UNIQUE KEY uq_wallets_name (name)');
}

/**
 * Upgrades created_at to millisecond precision on databases created before TIMESTAMP(3).
 * Same-second rows then sort by real time, with id as the final tie-break.
 */
async function upgradeTimestampPrecision(): Promise<void> {
  for (const table of ['wallets', 'transactions']) {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT DATETIME_PRECISION AS p FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'created_at'`,
      [table],
    );
    if (rows.length > 0 && Number(rows[0].p) < 3) {
      await pool.query(
        `ALTER TABLE ${table} MODIFY created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)`,
      );
    }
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
  await addPublicIds();
  await addUniqueNames();
  await upgradeTimestampPrecision();
  console.log(`Schema ready on ${env.db.host}/${env.db.database}`);
}
