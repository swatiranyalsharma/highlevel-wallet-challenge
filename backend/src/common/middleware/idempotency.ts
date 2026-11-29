import type { NextFunction, Request, Response } from 'express';
import { parseIdempotencyKey } from '../utils/idempotency';

declare global {
  namespace Express {
    interface Locals {
      idempotencyKey?: string;
    }
  }
}

/**
 * Reads and checks the optional Idempotency-Key header before the controller runs.
 * The duplicate check itself stays in the service, inside the database transaction.
 */
export function idempotencyKey(req: Request, res: Response, next: NextFunction): void {
  try {
    res.locals.idempotencyKey = parseIdempotencyKey(req);
    next();
  } catch (err) {
    next(err);
  }
}
