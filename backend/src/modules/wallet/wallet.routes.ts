import { Router } from 'express';
import { asyncHandler } from '../../common/middleware/asyncHandler';
import { idempotencyKey } from '../../common/middleware/idempotency';
import { validateWalletParam } from '../../common/middleware/validate';
import type { WalletController } from './wallet.controller';

/** Registers the setup, transact, and get-wallet routes. */
export function createWalletRoutes(controller: WalletController): Router {
  const router = Router();
  router.post('/setup', idempotencyKey, asyncHandler(controller.setup));
  router.post('/transact/:walletId', validateWalletParam('walletId'), idempotencyKey, asyncHandler(controller.transact));
  router.get('/wallet/:id', validateWalletParam('id'), asyncHandler(controller.getWallet));
  return router;
}
