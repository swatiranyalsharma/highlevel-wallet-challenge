import express from 'express';
import type { RequestHandler, Router } from 'express';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import { errorHandler, notFoundHandler } from './common/middleware/errorHandler';
import { noStore } from './common/middleware/noStore';
import { openApiSpec } from './docs/openapi';

/** Builds the Express app: CORS, JSON, routes, Swagger UI, and the error handlers. */
export function createApp(walletRouter: Router, transactionRouter: Router, rateLimit: RequestHandler) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(cors({ exposedHeaders: ['X-Total-Count', 'X-RateLimit-Limit', 'X-RateLimit-Remaining', 'Retry-After', 'Idempotent-Replayed', 'X-Wallet-RateLimit-Limit', 'X-Wallet-RateLimit-Remaining'] }));
  app.use(rateLimit);
  app.use(express.json());
  app.use(noStore);
  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  }); // load balancer probe; does not touch MySQL
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.use(walletRouter);
  app.use(transactionRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
