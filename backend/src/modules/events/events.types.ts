import type { IDbSession } from '../../types';

/** Every event the wallet domain emits. Amounts are 4-decimal strings so no precision is lost. */
export type WalletEvent =
  | {
      type: 'WalletCreated';
      aggregateId: string;
      payload: { walletId: string; name: string; balance: string; transactionId: string };
    }
  | {
      type: 'TransactionCreated';
      aggregateId: string;
      payload: {
        transactionId: string;
        walletId: string;
        amount: string;
        balance: string;
        type: 'CREDIT' | 'DEBIT';
        description: string;
      };
    };

/** An outbox row ready to publish. `id` is the dedupe key for consumers. */
export interface OutboxEvent {
  id: string;
  aggregateId: string;
  type: WalletEvent['type'];
  payload: WalletEvent['payload'];
  createdAt: string;
}

/** Writes and drains the transactional outbox. */
export interface IOutboxRepository {
  /** Records an event on the caller's transaction, so it commits or rolls back with the money. */
  add(session: IDbSession, event: WalletEvent): Promise<void>;
  /**
   * Runs `work` while holding this shard's relay lock, or returns null when another process holds it.
   * One holder per shard keeps each wallet's events in order.
   */
  withShardLock<T>(shard: number, work: (session: IDbSession) => Promise<T>): Promise<T | null>;
  fetchPending(session: IDbSession, shard: number, shards: number, limit: number): Promise<OutboxEvent[]>;
  markPublished(session: IDbSession, ids: string[]): Promise<void>;
  recordFailure(session: IDbSession, ids: string[], error: string): Promise<void>;
  /** Deletes published events older than `days`; pending ones are never deleted. */
  purgePublished(days: number): Promise<number>;
}

/** Sends events to a queue or log. Implementations must keep the given order. */
export interface IEventPublisher {
  readonly name: string;
  publish(events: OutboxEvent[]): Promise<void>;
}
