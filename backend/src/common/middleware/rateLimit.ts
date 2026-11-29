import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type Redis from 'ioredis';
import { StatusCodes } from 'http-status-codes';

type Hit = { count: number; resetAt: number };

/** Counts requests per key in a fixed window. */
export interface RateLimitStore {
  hit(key: string, windowMs: number): Promise<Hit>;
}

/**
 * INCR and set the expiry in one atomic step, so every instance shares one counter
 * and a key can never be left without a TTL.
 */
const HIT_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); ttl = tonumber(ARGV[1]) end
return { count, ttl }
`;

/** Shared counter in Redis: the limit holds across every API instance. */
export class RedisRateLimitStore implements RateLimitStore {
  /** Receives the shared Redis client. */
  constructor(private readonly redis: Redis) {}

  /** Increments this client's counter and returns it with the window end. */
  async hit(key: string, windowMs: number): Promise<Hit> {
    const [count, ttl] = (await this.redis.eval(HIT_SCRIPT, 1, `rl:${key}`, windowMs)) as [number, number];
    return { count: Number(count), resetAt: Date.now() + Number(ttl) };
  }
}

/** Per-process counter: used locally without Redis, and as a fallback while Redis is down. */
export class MemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string, Hit>();

  /** Increments this client's counter in memory. */
  async hit(key: string, windowMs: number): Promise<Hit> {
    const now = Date.now();
    if (this.buckets.size > 10_000) this.prune(now);
    const current = this.buckets.get(key);
    const bucket = current && now < current.resetAt ? current : { count: 0, resetAt: now + windowMs };
    bucket.count += 1;
    this.buckets.set(key, bucket);
    return { ...bucket };
  }

  /** Drops expired counters so the map does not grow without bound. */
  private prune(now: number): void {
    for (const [key, bucket] of this.buckets) {
      if (now >= bucket.resetAt) this.buckets.delete(key);
    }
  }
}

export type RateLimitOptions = {
  limit: number;
  windowMs: number;
  /** Shared store (Redis). Omit to use memory only. */
  store?: RateLimitStore;
};

/** Builds the per-IP rate limiter. Health checks are not counted. */
export function createRateLimiter({ limit, windowMs, store }: RateLimitOptions): RequestHandler {
  const fallback = new MemoryRateLimitStore();

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (req.path === '/health') {
      next();
      return;
    }

    const key = req.ip || 'unknown';
    let hit: Hit;
    try {
      hit = store ? await store.hit(key, windowMs) : await fallback.hit(key, windowMs);
    } catch {
      // Redis unavailable: keep serving with a per-instance limit rather than failing requests.
      hit = await fallback.hit(key, windowMs);
    }

    res.setHeader('X-RateLimit-Limit', String(limit));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, limit - hit.count)));

    if (hit.count > limit) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((hit.resetAt - Date.now()) / 1000))));
      res.status(StatusCodes.TOO_MANY_REQUESTS).json({ error: 'Too many requests' });
      return;
    }
    next();
  };
}
