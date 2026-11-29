import { Router } from 'express';
import type { RequestHandler } from 'express';
import { asyncHandler } from '../../common/middleware/asyncHandler';
import { idempotencyKey } from '../../common/middleware/idempotency';
import { validateWalletParam } from '../../common/middleware/validate';
import type { WalletController } from './wallet.controller';

/**
 * Registers the setup, transact, and get-wallet routes.
 * `walletLimiter` runs after the wallet id is validated, so it counts per wallet.
 */
export function createWalletRoutes(controller: WalletController, walletLimiter: RequestHandler): Router {
  const router = Router();
  router.post('/setup', idempotencyKey, asyncHandler(controller.setup));
  router.post(
    '/transact/:walletId',
    validateWalletParam('walletId'),
    walletLimiter,
    idempotencyKey,
    asyncHandler(controller.transact),
  );
  router.get('/wallet/:id', validateWalletParam('id'), asyncHandler(controller.getWallet));
  return router;
}
