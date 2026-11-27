import type { NextFunction, Request, Response } from 'express';

/** Forwards a rejected async route to the error middleware. Express 4 does not do this itself. */
export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res, next).catch(next);
  };
}
