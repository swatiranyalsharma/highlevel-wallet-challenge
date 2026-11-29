import Redis from 'ioredis';
import { env } from './env';

/**
 * Shared Redis client, or null when REDIS_URL is not set (local dev).
 * Commands fail fast while Redis is down instead of queueing, so the rate
 * limiter can fall back to memory rather than hang requests.
 */
export const redis: Redis | null = env.redisUrl
  ? new Redis(env.redisUrl, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 2000,
      // Railway's private network can be IPv6-only.
      family: 0,
    })
  : null;

let lastErrorLog = 0;
redis?.on('error', (err: Error) => {
  // Log at most once a minute so a Redis outage doesn't flood the logs.
  const now = Date.now();
  if (now - lastErrorLog > 60_000) {
    lastErrorLog = now;
    console.error(`Redis error: ${err.message}`);
  }
});
redis?.on('ready', () => console.log('Redis connected; rate limits are shared across instances'));
