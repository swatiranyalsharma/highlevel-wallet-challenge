import Redis from 'ioredis';
import { env } from '../src/config/env';

/**
 * Demo consumer: tails every wallet-events partition and prints events.
 * `npm run events:tail`. Needs REDIS_URL. A real consumer would use a consumer group
 * per partition and skip event ids it has already processed.
 */
async function main(): Promise<void> {
  if (!env.redisUrl) {
    console.error('Set REDIS_URL to tail events (without Redis, events are printed by the relay itself).');
    process.exit(1);
  }
  const redis = new Redis(env.redisUrl, { family: 0 });
  const keys = Array.from({ length: env.outbox.shards }, (_, i) => `wallet-events:${i}`);
  const lastIds = keys.map(() => '$');
  console.log(`Tailing ${keys.join(', ')}`);
  for (;;) {
    const result = (await redis.xread('BLOCK', 0, 'STREAMS', ...keys, ...lastIds)) as
      | [string, [string, string[]][]][]
      | null;
    for (const [key, entries] of result ?? []) {
      for (const [streamId, fields] of entries) {
        const data: Record<string, string> = {};
        for (let i = 0; i < fields.length; i += 2) data[fields[i]] = fields[i + 1];
        console.log(`${key} #${data.id} ${data.type} wallet=${data.aggregateId} ${data.payload}`);
        lastIds[keys.indexOf(key)] = streamId;
      }
    }
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
