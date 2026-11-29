import fs from 'fs';
import path from 'path';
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
  console.log(`Schema ready on ${env.db.host}/${env.db.database}`);
}
