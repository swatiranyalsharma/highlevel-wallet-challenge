import { pool, rawPool } from './config/db';
import { env } from './config/env';
import { redis } from './config/redis';
import { createRateLimiter, RedisRateLimitStore } from './common/middleware/rateLimit';
import { TransactionController } from './modules/transaction/transaction.controller';
import { TransactionRepository } from './modules/transaction/transaction.repository';
import { createTransactionRoutes } from './modules/transaction/transaction.routes';
import { TransactionService } from './modules/transaction/transaction.service';
import { WalletController } from './modules/wallet/wallet.controller';
import { WalletRepository } from './modules/wallet/wallet.repository';
import { createWalletRoutes } from './modules/wallet/wallet.routes';
import { WalletService } from './modules/wallet/wallet.service';

/** Constructs repositories, services, and controllers and returns their routers. */
export function createContainer() {
  const walletRepository = new WalletRepository(pool);
  const transactionRepository = new TransactionRepository(pool, rawPool);
  const walletService = new WalletService(walletRepository, transactionRepository);
  const transactionService = new TransactionService(transactionRepository, walletRepository);
  const walletController = new WalletController(walletService);
  const transactionController = new TransactionController(transactionService);

  return {
    walletRouter: createWalletRoutes(walletController),
    transactionRouter: createTransactionRoutes(transactionController),
    rateLimiter: createRateLimiter({
      ...env.rateLimit,
      store: redis ? new RedisRateLimitStore(redis) : undefined,
    }),
  };
}
