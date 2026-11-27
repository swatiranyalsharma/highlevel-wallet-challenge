import type { Request, Response } from 'express';
import type { WalletService } from './wallet.service';

export class WalletController {
  /** Receives the wallet service. */
  constructor(private readonly wallets: WalletService) {}

  /** Handles POST /setup. */
  setup = async (req: Request, res: Response): Promise<void> => {
    const result = await this.wallets.setup(req.body?.name, req.body?.balance);
    res.status(200).json(result);
  };

  /** Handles POST /transact/:walletId. */
  transact = async (req: Request, res: Response): Promise<void> => {
    const result = await this.wallets.transact(res.locals.walletId ?? '', req.body?.amount, req.body?.description);
    res.status(200).json(result);
  };

  /** Handles GET /wallet/:id. */
  getWallet = async (_req: Request, res: Response): Promise<void> => {
    const wallet = await this.wallets.getById(res.locals.walletId ?? '');
    res.status(200).json(wallet);
  };
}
