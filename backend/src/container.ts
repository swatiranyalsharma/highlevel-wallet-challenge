import { pool, rawPool } from './config/db';
import { env } from './config/env';
import { redis } from './config/redis';
import { createRateLimiter, RedisRateLimitStore } from './common/middleware/rateLimit';
import { OutboxRelay } from './modules/events/outbox.relay';
import { OutboxRepository } from './modules/events/outbox.repository';
import { LogEventPublisher, RedisStreamEventPublisher } from './modules/events/publishers';
import { TransactionController } from './modules/transaction/transaction.controller';
import { TransactionRepository } from './modules/transaction/transaction.repository';
import { createTransactionRoutes } from './modules/transaction/transaction.routes';
import { TransactionService } from './modules/transaction/transaction.service';
import { WalletController } from './modules/wallet/wallet.controller';
import { WalletRepository } from './modules/wallet/wallet.repository';
import { createWalletRoutes } from './modules/wallet/wallet.routes';
import { WalletService } from './modules/wallet/wallet.service';

/**
 * Builds one relay per outbox shard. Redis Streams when REDIS_URL is set, otherwise a log publisher.
 * Used by the API (OUTBOX_RELAY=api) or by the separate worker (OUTBOX_RELAY=worker).
 */
export function createOutboxRelays(): OutboxRelay[] {
  const outbox = new OutboxRepository(pool);
  const publisher = redis ? new RedisStreamEventPublisher(redis, env.outbox.shards) : new LogEventPublisher();
  return Array.from({ length: env.outbox.shards }, (_, shard) =>
    new OutboxRelay(outbox, publisher, { shard, shards: env.outbox.shards, batchSize: env.outbox.batchSize }),
  );
}

/** Purges published outbox rows older than 7 days, now and then hourly. */
export function startOutboxPurge(): void {
  const outbox = new OutboxRepository(pool);
  const purge = () => outbox.purgePublished(7).catch((err: unknown) => console.error('Outbox purge:', err));
  void purge();
  setInterval(purge, 60 * 60 * 1000).unref();
}

/** Constructs repositories, services, and controllers and returns their routers. */
export function createContainer() {
  const walletRepository = new WalletRepository(pool);
  const transactionRepository = new TransactionRepository(pool, rawPool);
  const outboxRepository = new OutboxRepository(pool);
  const walletService = new WalletService(walletRepository, transactionRepository, outboxRepository);
  const transactionService = new TransactionService(transactionRepository, walletRepository);
  const walletController = new WalletController(walletService);
  const transactionController = new TransactionController(transactionService);

  const rateLimitStore = redis ? new RedisRateLimitStore(redis) : undefined;
  const { limit, windowMs, walletLimit } = env.rateLimit;

  // Per wallet on POST /transact: stable even when the client's IP changes or is shared.
  const walletLimiter = createRateLimiter({
    limit: walletLimit,
    windowMs,
    store: rateLimitStore,
    keyFor: (_req, res) => (res.locals.walletId ? `wallet:${res.locals.walletId}` : undefined),
    headerPrefix: 'X-Wallet-RateLimit',
    message: 'Too many transactions for this wallet, try again shortly',
  });

  return {
    walletRouter: createWalletRoutes(walletController, walletLimiter),
    transactionRouter: createTransactionRoutes(transactionController),
    // Per IP on every route: a coarse guard against floods.
    rateLimiter: createRateLimiter({ limit, windowMs, store: rateLimitStore }),
  };
}
