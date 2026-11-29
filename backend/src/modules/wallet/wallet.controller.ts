import type { Request, Response } from 'express';
import { StatusCodes } from 'http-status-codes';
import { sendWithReplayHeader } from '../../common/utils/idempotency';
import type { WalletService } from './wallet.service';

export class WalletController {
  /** Receives the wallet service. */
  constructor(private readonly wallets: WalletService) {}

  /** Handles POST /setup. */
  setup = async (req: Request, res: Response): Promise<void> => {
    const outcome = await this.wallets.setup(req.body?.name, req.body?.balance, res.locals.idempotencyKey);
    sendWithReplayHeader(res, outcome);
  };

  /** Handles POST /transact/:walletId. */
  transact = async (req: Request, res: Response): Promise<void> => {
    const outcome = await this.wallets.transact(
      res.locals.walletId ?? '',
      req.body?.amount,
      req.body?.description,
      res.locals.idempotencyKey,
    );
    sendWithReplayHeader(res, outcome);
  };

  /** Handles GET /wallet/:id. */
  getWallet = async (_req: Request, res: Response): Promise<void> => {
    const wallet = await this.wallets.getById(res.locals.walletId ?? '');
    res.status(StatusCodes.OK).json(wallet);
  };
}
