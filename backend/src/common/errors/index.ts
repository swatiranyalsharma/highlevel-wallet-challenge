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
    super(400, message);
  }
}

export class NotFoundError extends HttpError {
  /** Rejects a missing wallet with status 404. */
  constructor(message = 'Wallet not found') {
    super(404, message);
  }
}

export class BalanceLimitError extends HttpError {
  /** Rejects a credit that would push the balance above the wallet maximum, with status 422. */
  constructor(message = 'Balance limit exceeded: a wallet can hold at most 10000000000.0000') {
    super(422, message);
  }
}

export class InsufficientBalanceError extends HttpError {
  /** Rejects a debit that would make the balance negative, with status 422. */
  constructor(message = 'Insufficient balance') {
    super(422, message);
  }
}
