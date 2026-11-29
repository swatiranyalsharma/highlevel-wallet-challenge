import { pool } from './config/db';
import { env } from './config/env';
import { redis } from './config/redis';
import { applySchema } from './config/schema';
import { createOutboxRelays, startOutboxPurge } from './container';

/**
 * Standalone outbox relay: `npm run worker` (dev) or `npm run start:worker` (prod).
 * Reuses the same container as the API, so no business logic is duplicated.
 * Run it with OUTBOX_RELAY=worker on the API so only the worker publishes. Several
 * workers are safe: each shard's MySQL lock lets one publisher at a time, which keeps order.
 */
async function main(): Promise<void> {
  await applySchema();
  const relays = createOutboxRelays();
  const stops = relays.map((relay) => relay.start(env.outbox.intervalMs));
  startOutboxPurge();
  console.log(`Outbox worker started: ${relays.length} shard(s), publisher=${redis ? 'redis-streams' : 'log'}`);

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`${signal} received, draining outbox worker…`);
    await Promise.all(stops.map((stop) => stop()));
    await pool.end();
    redis?.disconnect();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
