import type { Request, Response } from 'express';
import type { TransactionCsvRow } from './transaction.types';
import type { TransactionService } from './transaction.service';
import { BalanceLimitError } from '../../common/errors';

export class TransactionController {
  /** Receives the transaction service. */
  constructor(private readonly transactions: TransactionService) {}

  /** Handles GET /transactions and sets X-Total-Count. */
  list = async (_req: Request, res: Response): Promise<void> => {
    const result = await this.transactions.list(res.locals.listQuery!);
    res.setHeader('X-Total-Count', String(result.total));
    res.status(200).json(result.transactions);
  };

  /** Handles GET /transactions/export and streams the CSV download. */
  exportCsv = async (req: Request, res: Response): Promise<void> => {
    const { stream, filename } = await this.transactions.openExport(
      res.locals.walletId ?? '',
      res.locals.from,
      res.locals.to,
    );
    res.status(200);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.write(this.transactions.csvHeader());

    /** Resumes the database stream after the HTTP response drains. */
    const onDrain = () => stream.resume();
    res.on('drain', onDrain);
    req.on('close', () => stream.destroy());

    stream.on('data', (row: TransactionCsvRow) => {
      const ok = res.write(this.transactions.toCsvLine(row));
      if (!ok) stream.pause();
    });
    stream.on('end', () => {
      res.off('drain', onDrain);
      res.end();
    });
    stream.on('error', (err) => {
      console.error(err);
      res.off('drain', onDrain);
      if (!res.writableEnded) res.end();
    });
  };
}
