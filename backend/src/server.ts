import { createApp } from './app';
import { env } from './config/env';
import { applySchema } from './config/schema';
import { createContainer } from './container';

const { walletRouter, transactionRouter, rateLimiter } = createContainer();
const app = createApp(walletRouter, transactionRouter, rateLimiter);

applySchema()
  .then(() => {
    app.listen(env.port, '0.0.0.0', () => {
      console.log(`Wallet API listening on ${env.port}`);
    });
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
