import type { NextFunction, Request, Response } from 'express';

const WINDOW_MS = 60_000;
const CAP = 1000;

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

/** Drops expired client counters so the map does not grow without bound. */
function prune(now: number): void {
  for (const [key, bucket] of buckets) {
    if (now >= bucket.resetAt) buckets.delete(key);
  }
}

/** Allows 1000 requests per IP per minute. Health checks are not counted. */
export function rateLimit(req: Request, res: Response, next: NextFunction): void {
  if (req.path === '/health') {
    next();
    return;
  }

  const now = Date.now();
  if (buckets.size > CAP * 2) prune(now);

  const key = req.ip || 'unknown';
  const current = buckets.get(key);
  const bucket = current && now < current.resetAt ? current : { count: 0, resetAt: now + WINDOW_MS };
  bucket.count += 1;
  buckets.set(key, bucket);

  const remaining = Math.max(0, CAP - bucket.count);
  res.setHeader('X-RateLimit-Limit', String(CAP));
  res.setHeader('X-RateLimit-Remaining', String(remaining));

  if (bucket.count > CAP) {
    res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
    res.status(429).json({ error: 'Too many requests' });
    return;
  }
  next();
}
