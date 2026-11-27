import { createApp } from './app';
import { env } from './config/env';
import { createContainer } from './container';

const { walletRouter, transactionRouter } = createContainer();
const app = createApp(walletRouter, transactionRouter);

app.listen(env.port, () => {
  console.log(`Wallet API listening on ${env.port}`);
});
