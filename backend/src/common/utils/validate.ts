import type { Request } from 'express';
import { ValidationError } from '../errors';
import type { ListTransactionsQuery, SortBy, SortOrder } from '../../types';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Accepts a wallet's public UUID (any letter case) and returns it lowercased. */
export function parseWalletId(input: unknown): string {
  const value = Array.isArray(input) ? input[0] : input;
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!UUID_PATTERN.test(raw)) throw new ValidationError('Invalid wallet id');
  return raw;
}

/** Reads skip, limit, sortBy, and order, applying defaults and the sort whitelist. */
export function parseListQuery(query: Request['query']): ListTransactionsQuery {
  return {
    walletId: parseWalletId(query.walletId),
    skip: parseBoundedInt(query.skip, 0, 'skip'),
    limit: parseLimit(query.limit),
    sortBy: parseSortBy(query.sortBy),
    order: parseOrder(query.order),
    ...parseDateFilter(query),
  };
}

/** Requires a trimmed name of 1 to 100 characters. */
export function parseName(input: unknown): string {
  if (typeof input !== 'string') throw new ValidationError('name is required');
  const name = input.trim();
  if (name.length < 1 || name.length > 100) {
    throw new ValidationError('name must be 1–100 characters');
  }
  return name;
}

/** Requires a trimmed description of 1 to 255 characters. */
export function parseDescription(input: unknown): string {
  if (typeof input !== 'string') throw new ValidationError('description is required');
  const description = input.trim();
  if (description.length < 1 || description.length > 255) {
    throw new ValidationError('description must be 1–255 characters');
  }
  return description;
}

/** Uses the first value when Express gives a repeated query parameter. */
function first(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}

/** Parses a non-negative integer, or returns the fallback when the field is omitted. */
function parseBoundedInt(input: unknown, fallback: number, field: string): number {
  const value = first(input);
  if (value === undefined || value === '') return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new ValidationError(`Invalid ${field}`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new ValidationError(`Invalid ${field}`);
  return parsed;
}

/** Defaults limit to 10 and caps it at 100. */
function parseLimit(input: unknown): number {
  const limit = parseBoundedInt(input, 10, 'limit');
  if (limit < 1) throw new ValidationError('limit must be at least 1');
  return Math.min(limit, 100);
}

/** Allows only date or amount. Defaults to date. */
function parseSortBy(input: unknown): SortBy {
  const value = first(input);
  if (value === undefined || value === '') return 'date';
  if (value === 'date' || value === 'amount') return value;
  throw new ValidationError('sortBy must be date or amount');
}

/** Allows only ASC or DESC. Defaults to DESC. */
function parseOrder(input: unknown): SortOrder {
  const value = first(input);
  if (value === undefined || value === '') return 'DESC';
  if (typeof value !== 'string') throw new ValidationError('order must be ASC or DESC');
  const upper = value.toUpperCase();
  if (upper === 'ASC' || upper === 'DESC') return upper;
  throw new ValidationError('order must be ASC or DESC');
}

/** Reads optional from and to instants. Both ends are inclusive. */
export function parseDateFilter(query: Request['query']): { from?: Date; to?: Date } {
  const from = parseOptionalInstant(query.from, 'from');
  const to = parseOptionalInstant(query.to, 'to');
  if (from && to && from.getTime() > to.getTime()) {
    throw new ValidationError('from must be before to');
  }
  return { from, to };
}

/** Parses one optional ISO datetime query value. */
function parseOptionalInstant(input: unknown, field: string): Date | undefined {
  const value = first(input);
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    throw new ValidationError(`Invalid ${field}`);
  }
  return new Date(value);
}
