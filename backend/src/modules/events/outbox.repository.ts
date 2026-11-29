import type { RowDataPacket } from 'mysql2';
import type { Pool } from 'mysql2/promise';
import { DbSession } from '../../config/db';
import { toIso } from '../../common/utils/date';
import type { IDbSession } from '../../types';
import type { IOutboxRepository, OutboxEvent, WalletEvent } from './events.types';

type OutboxRow = RowDataPacket & {
  id: number | string;
  aggregate_id: string;
  event_type: WalletEvent['type'];
  payload: unknown;
  created_at: Date | string;
};

export class OutboxRepository implements IOutboxRepository {
  /** Keeps the pool; the relay takes its own connection to hold the shard lock. */
  constructor(private readonly pool: Pool) {}

  /** Inserts the event on the caller's transaction. */
  async add(session: IDbSession, event: WalletEvent): Promise<void> {
    await this.connection(session).query(
      'INSERT INTO outbox_events (aggregate_id, event_type, payload) VALUES (?, ?, ?)',
      [event.aggregateId, event.type, JSON.stringify(event.payload)],
    );
  }

  /** Holds a MySQL named lock for the shard while `work` runs. GET_LOCK(…, 0) never waits. */
  async withShardLock<T>(shard: number, work: (session: IDbSession) => Promise<T>): Promise<T | null> {
    const connection = await this.pool.getConnection();
    const lockName = `wallet_outbox_relay_${shard}`;
    try {
      const [rows] = await connection.query<RowDataPacket[]>('SELECT GET_LOCK(?, 0) AS got', [lockName]);
      if (Number(rows[0]?.got) !== 1) return null;
      try {
        return await work(new DbSession(connection));
      } finally {
        await connection.query('SELECT RELEASE_LOCK(?)', [lockName]);
      }
    } finally {
      connection.release();
    }
  }

  /** Oldest unpublished events of this shard, in id (commit) order. Wallets map to shards by CRC32. */
  async fetchPending(session: IDbSession, shard: number, shards: number, limit: number): Promise<OutboxEvent[]> {
    const [rows] = await this.connection(session).query<OutboxRow[]>(
      `SELECT id, aggregate_id, event_type, payload, created_at
       FROM outbox_events
       WHERE published_at IS NULL AND MOD(CRC32(aggregate_id), ?) = ?
       ORDER BY id
       LIMIT ?`,
      [shards, shard, limit],
    );
    return rows.map((row) => ({
      id: String(row.id),
      aggregateId: row.aggregate_id,
      type: row.event_type,
      payload: typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload,
      createdAt: toIso(row.created_at),
    }));
  }

  /** Stamps the events as sent. */
  async markPublished(session: IDbSession, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.connection(session).query(
      'UPDATE outbox_events SET published_at = CURRENT_TIMESTAMP(3) WHERE id IN (?)',
      [ids],
    );
  }

  /** Counts a failed attempt so stuck events are visible. They stay pending and are retried. */
  async recordFailure(session: IDbSession, ids: string[], error: string): Promise<void> {
    if (ids.length === 0) return;
    await this.connection(session).query(
      'UPDATE outbox_events SET attempts = attempts + 1, last_error = ? WHERE id IN (?)',
      [error.slice(0, 255), ids],
    );
  }

  /** Deletes published events past the retention window, in small batches to keep locks short. */
  async purgePublished(days: number): Promise<number> {
    let total = 0;
    for (;;) {
      const [result] = await this.pool.query(
        `DELETE FROM outbox_events
         WHERE published_at IS NOT NULL AND published_at < (CURRENT_TIMESTAMP(3) - INTERVAL ? DAY)
         LIMIT 1000`,
        [days],
      );
      const affected = (result as { affectedRows?: number }).affectedRows ?? 0;
      total += affected;
      if (affected < 1000) return total;
    }
  }

  /** Returns the MySQL connection hidden inside a session. */
  private connection(session: IDbSession): DbSession['connection'] {
    if (!(session instanceof DbSession)) throw new Error('Expected a database session');
    return session.connection;
  }
}
