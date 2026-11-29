import Decimal from 'decimal.js';
import { ValidationError } from '../errors';

const MONEY_PATTERN = /^-?\d+(\.\d{1,4})?$/;
const MAX_ABS = new Decimal('1000000000');

/**
 * Highest balance a wallet may reach through credits.
 * A JSON number keeps 15 significant digits exactly; with 4 decimal places
 * that leaves 11 integer digits, so 10,000,000,000.0000 is the largest round
 * value that toNumber() still returns exactly. It is also far below the
 * DECIMAL(19,4) column maximum, so MySQL never overflows.
 */
export const MAX_BALANCE_TEXT = '10000000000';

export type MoneyParseOptions = {
  allowZero?: boolean;
  allowNegative?: boolean;
  field?: string;
};

export class Money {
  /** Stores the decimal value. Callers use parse, fromDatabase, or zero. */
  private constructor(private readonly value: Decimal) {}

  /** Accepts a number or numeric string with at most 4 decimal places. */
  static parse(input: unknown, options: MoneyParseOptions = {}): Money {
    const field = options.field ?? 'amount';
    const allowZero = options.allowZero ?? false;
    const allowNegative = options.allowNegative ?? true;

    let raw: string;
    if (typeof input === 'number') {
      if (!Number.isFinite(input)) throw new ValidationError(`Invalid ${field}`);
      raw = String(input);
    } else if (typeof input === 'string') {
      raw = input.trim();
    } else {
      throw new ValidationError(`${field} is required`);
    }

    if (!MONEY_PATTERN.test(raw)) {
      throw new ValidationError(`${field} must be a number with at most 4 decimal places`);
    }

    const value = new Decimal(raw);
    if (value.abs().gt(MAX_ABS)) {
      throw new ValidationError(`${field} must not exceed 1000000000`);
    }
    if (!allowNegative && value.isNegative()) {
      throw new ValidationError(`${field} must be greater than or equal to 0`);
    }
    if (!allowZero && value.isZero()) {
      throw new ValidationError(`${field} must not be zero`);
    }
    return new Money(value);
  }

  /** Wraps a DECIMAL value read from MySQL without re-checking the request rules. */
  static fromDatabase(value: string | number): Money {
    return new Money(new Decimal(String(value)));
  }

  /** Returns a zero amount for a setup that omitted the opening balance. */
  static zero(): Money {
    return new Money(new Decimal(0));
  }

  /** Adds another amount using decimal arithmetic. */
  add(other: Money): Money {
    return new Money(this.value.plus(other.value));
  }

  /** Returns the highest balance a wallet may reach. */
  static maxBalance(): Money {
    return new Money(new Decimal(MAX_BALANCE_TEXT));
  }

  /** Reports whether two amounts are equal, ignoring trailing zeros (1.5 equals 1.5000). */
  equals(other: Money): boolean {
    return this.value.eq(other.value);
  }

  /** Reports whether this amount is strictly greater than another. */
  isGreaterThan(other: Money): boolean {
    return this.value.gt(other.value);
  }

  /** Reports whether this amount is below zero. */
  isNegative(): boolean {
    return this.value.isNegative();
  }

  /** Reports whether this amount is zero. */
  isZero(): boolean {
    return this.value.isZero();
  }

  /** Reports whether this amount is above zero. A credit must be positive. */
  isPositive(): boolean {
    return this.value.isPositive();
  }

  /** Formats the amount for storage, using 4 decimal places by default. */
  toFixed(digits = 4): string {
    return this.value.toFixed(digits);
  }

  /** Converts the amount to a JSON number. */
  toNumber(): number {
    return this.value.toNumber();
  }
}
