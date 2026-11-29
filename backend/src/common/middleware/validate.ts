import type { NextFunction, Request, Response } from 'express';
import type { ListTransactionsQuery } from '../../types';
import { parseDateFilter, parseListQuery, parseWalletId } from '../utils/validate';

declare global {
  namespace Express {
    interface Locals {
      walletId?: string;
      listQuery?: ListTransactionsQuery;
      from?: Date;
      to?: Date;
    }
  }
}

/** Checks the wallet id in a route param before the controller runs. */
export function validateWalletParam(param: 'id' | 'walletId') {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      res.locals.walletId = parseWalletId(req.params[param]);
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** Checks the walletId query parameter before the controller runs. */
export function validateWalletQuery(req: Request, res: Response, next: NextFunction): void {
  try {
    res.locals.walletId = parseWalletId(req.query.walletId);
    const range = parseDateFilter(req.query);
    res.locals.from = range.from;
    res.locals.to = range.to;
    next();
  } catch (err) {
    next(err);
  }
}

/** Checks the transaction list query before the controller runs. */
export function validateListQuery(req: Request, res: Response, next: NextFunction): void {
  try {
    res.locals.listQuery = parseListQuery(req.query);
    next();
  } catch (err) {
    next(err);
  }
}
