import { Router } from 'express';
import { asyncHandler } from '../../common/middleware/asyncHandler';
import { validateListQuery, validateWalletQuery } from '../../common/middleware/validate';
import type { TransactionController } from './transaction.controller';

/** Registers the transaction list and CSV export routes. */
export function createTransactionRoutes(controller: TransactionController): Router {
  const router = Router();
  router.get('/transactions/export', validateWalletQuery, asyncHandler(controller.exportCsv));
  router.get('/transactions', validateListQuery, asyncHandler(controller.list));
  return router;
}
