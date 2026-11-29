import type { IEventPublisher, IOutboxRepository } from './events.types';

export type RelayOptions = {
  shard: number;
  shards: number;
  batchSize: number;
};

/**
 * Moves committed outbox rows to the publisher, oldest first.
 * Delivery is at-least-once: if the process dies after publishing but before marking,
 * the batch is sent again, so consumers dedupe on the event id.
 */
export class OutboxRelay {
  /** Receives the outbox, the publisher, and which shard this relay owns. */
  constructor(
    private readonly outbox: IOutboxRepository,
    private readonly publisher: IEventPublisher,
    private readonly options: RelayOptions,
  ) {}

  /** Publishes one batch. Returns how many events were sent, or 0 if another process owns the shard. */
  async runOnce(): Promise<number> {
    const { shard, shards, batchSize } = this.options;
    const sent = await this.outbox.withShardLock(shard, async (session) => {
      const events = await this.outbox.fetchPending(session, shard, shards, batchSize);
      if (events.length === 0) return 0;
      const ids = events.map((event) => event.id);
      try {
        await this.publisher.publish(events);
      } catch (err) {
        // Leave the batch pending and retry it next tick, in the same order.
        await this.outbox.recordFailure(session, ids, err instanceof Error ? err.message : String(err));
        throw err;
      }
      await this.outbox.markPublished(session, ids);
      return events.length;
    });
    return sent ?? 0;
  }

  /** Polls until stopped. A full batch runs again at once; otherwise it waits `intervalMs`. */
  start(intervalMs: number): () => Promise<void> {
    let stopped = false;
    let timer: NodeJS.Timeout | undefined;
    let running: Promise<void> = Promise.resolve();

    const tick = async (): Promise<void> => {
      if (stopped) return;
      let sent = 0;
      try {
        sent = await this.runOnce();
      } catch (err) {
        console.error(`Outbox relay shard ${this.options.shard}:`, err instanceof Error ? err.message : err);
      }
      if (stopped) return;
      timer = setTimeout(() => {
        running = tick();
      }, sent === this.options.batchSize ? 0 : intervalMs);
    };

    running = tick();
    return async () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      await running;
    };
  }
}
