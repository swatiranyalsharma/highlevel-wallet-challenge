/** Creates a unique Idempotency-Key for one logical submission. */
export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** True when the request never got an HTTP answer (offline, timeout, connection reset). */
export function isNetworkError(err: unknown): boolean {
  return err instanceof TypeError;
}
