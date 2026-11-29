import { createApp } from './app';
import { env } from './config/env';
import { applySchema } from './config/schema';
import { createContainer, createOutboxRelays, startOutboxPurge } from './container';

const { walletRouter, transactionRouter, rateLimiter } = createContainer();
const app = createApp(walletRouter, transactionRouter, rateLimiter);

applySchema()
  .then(() => {
    app.listen(env.port, '0.0.0.0', () => {
      console.log(`Wallet API listening on ${env.port}`);
      if (env.outbox.relayMode === 'api') {
        createOutboxRelays().forEach((relay) => relay.start(env.outbox.intervalMs));
        startOutboxPurge();
        console.log(`Outbox relay running in the API process (${env.outbox.shards} shard(s))`);
      }
    });
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
