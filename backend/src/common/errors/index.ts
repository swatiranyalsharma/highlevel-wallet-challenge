import { StatusCodes } from 'http-status-codes';

export class HttpError extends Error {
  readonly status: number;

  /** Creates an error that the API returns with this HTTP status. */
  constructor(status: number, message: string) {
    super(message);
    this.name = new.target.name;
    this.status = status;
  }
}

export class ValidationError extends HttpError {
  /** Rejects bad input with status 400. */
  constructor(message: string) {
    super(StatusCodes.BAD_REQUEST, message);
  }
}

export class NotFoundError extends HttpError {
  /** Rejects a missing wallet with status 404. */
  constructor(message = 'Wallet not found') {
    super(StatusCodes.NOT_FOUND, message);
  }
}

export class BalanceLimitError extends HttpError {
  /** Rejects a credit that would push the balance above the wallet maximum, with status 422. */
  constructor(message = 'Balance limit exceeded: a wallet can hold at most 10000000000.0000') {
    super(StatusCodes.UNPROCESSABLE_ENTITY, message);
  }
}

export class IdempotencyConflictError extends HttpError {
  /** Rejects an Idempotency-Key reused with a different request body, with status 422. */
  constructor(message = 'Idempotency-Key was already used with a different request') {
    super(StatusCodes.UNPROCESSABLE_ENTITY, message);
  }
}

export class UsernameTakenError extends HttpError {
  /** Rejects a setup whose username already belongs to another wallet, with status 409. */
  constructor(message = 'Username is already taken') {
    super(StatusCodes.CONFLICT, message);
  }
}

export class InsufficientBalanceError extends HttpError {
  /** Rejects a debit that would make the balance negative, with status 422. */
  constructor(message = 'Insufficient balance') {
    super(StatusCodes.UNPROCESSABLE_ENTITY, message);
  }
}
