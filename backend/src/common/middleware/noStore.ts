import type { NextFunction, Request, Response } from 'express';

/** Tells clients not to cache wallet balances or transaction lists. */
export function noStore(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store');
  next();
}
