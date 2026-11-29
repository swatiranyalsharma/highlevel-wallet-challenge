import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import type { Idempotent } from '../../types';
import { ValidationError } from '../errors';

const KEY_PATTERN = /^[A-Za-z0-9_\-:.]{1,100}$/;

/** Reads the optional Idempotency-Key header. Absent means the request is not idempotent. */
export function parseIdempotencyKey(req: Request): string | undefined {
  const raw = req.get('Idempotency-Key');
  if (raw === undefined || raw.trim() === '') return undefined;
  const key = raw.trim();
  if (!KEY_PATTERN.test(key)) {
    throw new ValidationError('Idempotency-Key must be 1–100 characters: letters, digits, _ - : .');
  }
  return key;
}

/** Sends a service result as 200 JSON, marking a replay with Idempotent-Replayed: true. */
export function sendWithReplayHeader<T>(res: Response, { result, replayed }: Idempotent<T>): void {
  if (replayed) res.setHeader('Idempotent-Replayed', 'true');
  res.status(StatusCodes.OK).json(result);
}
