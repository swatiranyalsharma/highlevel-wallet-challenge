import type Redis from 'ioredis';
import type { IEventPublisher, OutboxEvent } from './events.types';

/** Prints events. Used locally without Redis so the outbox still drains and you can see it work. */
export class LogEventPublisher implements IEventPublisher {
  readonly name = 'log';

  /** Logs each event in order. */
  async publish(events: OutboxEvent[]): Promise<void> {
    for (const event of events) {
      console.log(`[event] #${event.id} ${event.type} wallet=${event.aggregateId}`, JSON.stringify(event.payload));
    }
  }
}

/**
 * Publishes to Redis Streams, one stream per partition: `wallet-events:<n>`.
 * A wallet always maps to the same partition, so its events stay in order while
 * different wallets are consumed in parallel (like a Kafka key or an SQS FIFO group).
 */
export class RedisStreamEventPublisher implements IEventPublisher {
  readonly name = 'redis-streams';

  /** Receives the Redis client, the number of stream partitions, and a cap on stream length. */
  constructor(
    private readonly redis: Redis,
    private readonly partitions: number,
    private readonly maxLen = 100_000,
  ) {}

  /** Appends events in one round trip; the pipeline keeps their order. */
  async publish(events: OutboxEvent[]): Promise<void> {
    if (events.length === 0) return;
    const pipeline = this.redis.pipeline();
    for (const event of events) {
      pipeline.xadd(
        streamKey(event.aggregateId, this.partitions),
        'MAXLEN',
        '~',
        this.maxLen,
        '*',
        'id', event.id,
        'type', event.type,
        'aggregateId', event.aggregateId,
        'payload', JSON.stringify(event.payload),
        'createdAt', event.createdAt,
      );
    }
    const results = await pipeline.exec();
    const failed = results?.find(([err]) => err);
    if (failed?.[0]) throw failed[0];
  }
}

/** Maps a wallet to a stream partition with FNV-1a, so the mapping is stable across processes. */
export function streamKey(aggregateId: string, partitions: number): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < aggregateId.length; i++) {
    hash ^= aggregateId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `wallet-events:${hash % Math.max(1, partitions)}`;
}
