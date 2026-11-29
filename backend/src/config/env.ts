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
  rateLimit: {
    limit: Number(process.env.RATE_LIMIT_MAX || 1000),
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000),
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
