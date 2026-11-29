import fs from 'fs';
import path from 'path';
import { pool } from '../src/config/db';
import { applySchema } from '../src/config/schema';

/** Applies schema.sql from a laptop, then closes the pool. */
async function main(): Promise<void> {
  await applySchema();
  await pool.end();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
