import type { NextFunction, Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { HttpError } from '../errors';

/** Responds 404 when no route matches. */
export function notFoundHandler(_req: Request, res: Response): void {
  res.status(StatusCodes.NOT_FOUND).json({ error: 'Not found' });
}

/** Turns known errors into `{ error }` JSON and hides unexpected failures as 500. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err instanceof SyntaxError) {
    res.status(StatusCodes.BAD_REQUEST).json({ error: 'Invalid JSON' });
    return;
  }
  // body-parser errors (e.g. payload too large) carry their own 4xx status.
  const status = (err as { status?: number; statusCode?: number })?.status ?? (err as { statusCode?: number })?.statusCode;
  if (typeof status === 'number' && status >= StatusCodes.BAD_REQUEST && status < StatusCodes.INTERNAL_SERVER_ERROR) {
    res.status(status).json({ error: status === StatusCodes.REQUEST_TOO_LONG ? 'Request body too large' : 'Bad request' });
    return;
  }
  console.error(err);
  res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({ error: 'Internal server error' });
}
