import { Router } from 'express';
import { asyncHandler } from '../../common/middleware/asyncHandler';
import { validateWalletParam } from '../../common/middleware/validate';
import type { WalletController } from './wallet.controller';

/** Registers the setup, transact, and get-wallet routes. */
export function createWalletRoutes(controller: WalletController): Router {
  const router = Router();
  router.post('/setup', asyncHandler(controller.setup));
  router.post('/transact/:walletId', validateWalletParam('walletId'), asyncHandler(controller.transact));
  router.get('/wallet/:id', validateWalletParam('id'), asyncHandler(controller.getWallet));
  return router;
}
