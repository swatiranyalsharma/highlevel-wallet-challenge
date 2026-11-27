import express from 'express';
import type { Router } from 'express';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import { errorHandler, notFoundHandler } from './common/middleware/errorHandler';
import { noStore } from './common/middleware/noStore';
import { openApiSpec } from './docs/openapi';

/** Builds the Express app: CORS, JSON, routes, Swagger UI, and the error handlers. */
export function createApp(walletRouter: Router, transactionRouter: Router) {
  const app = express();
  app.use(cors({ exposedHeaders: ['X-Total-Count'] }));
  app.use(express.json());
  app.use(noStore);
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.use(walletRouter);
  app.use(transactionRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
