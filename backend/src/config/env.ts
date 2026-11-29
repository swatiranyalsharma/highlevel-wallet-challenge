import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

/** Turns SSL on for public Railway hosts, and for DB_SSL=true. */
function dbSsl(): boolean {
  if (process.env.DB_SSL === 'true') return true;
  if (process.env.DB_SSL === 'false') return false;
  const host = process.env.DB_HOST || process.env.MYSQLHOST || '';
  return host.includes('rlwy.net');
}

export const env = {
  port: Number(process.env.PORT || 3000),
  // Unset locally: the rate limiter then uses memory. On Railway, reference the Redis service's REDIS_URL.
  redisUrl: process.env.REDIS_URL || '',
  outbox: {
    // 'api' runs the relay inside the API process (one deploy). 'worker' leaves it to `npm run worker`.
    relayMode: process.env.OUTBOX_RELAY === 'worker' ? 'worker' : 'api',
    // Partitions for ordering: a wallet always maps to one shard. Raise it to publish in parallel.
    shards: Math.max(1, Number(process.env.OUTBOX_SHARDS || 1)),
    batchSize: Math.max(1, Number(process.env.OUTBOX_BATCH_SIZE || 100)),
    intervalMs: Math.max(50, Number(process.env.OUTBOX_INTERVAL_MS || 500)),
  },
  rateLimit: {
    limit: Number(process.env.RATE_LIMIT_MAX || 1000),
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000),
    // Per-wallet cap on POST /transact. A wallet id is stable across networks, unlike an IP.
    walletLimit: Number(process.env.WALLET_RATE_LIMIT_MAX || 120),
  },
  db: {
    host: process.env.DB_HOST || process.env.MYSQLHOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || process.env.MYSQLPORT || 3306),
    user: process.env.DB_USER || process.env.MYSQLUSER || 'root',
    password: process.env.DB_PASSWORD ?? process.env.MYSQLPASSWORD ?? '',
    database: process.env.DB_NAME || process.env.MYSQLDATABASE || 'wallet',
    ssl: dbSsl(),
  },
};
