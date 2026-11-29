import { API_URL, request } from './client';

export type Transaction = {
  id: string;
  walletId: string;
  amount: number;
  balance: number;
  description: string;
  date: string;
  type: 'CREDIT' | 'DEBIT';
};

export type SortBy = 'date' | 'amount';
export type SortOrder = 'ASC' | 'DESC';

export type TransactionRange = {
  from?: string;
  to?: string;
};

/** Loads one page of transactions and the total from X-Total-Count. */
export async function listTransactions(params: {
  walletId: string;
  skip: number;
  limit: number;
  sortBy: SortBy;
  order: SortOrder;
  from?: string;
  to?: string;
}): Promise<{ transactions: Transaction[]; total: number }> {
  const query = new URLSearchParams({
    walletId: params.walletId,
    skip: String(params.skip),
    limit: String(params.limit),
    sortBy: params.sortBy,
    order: params.order,
  });
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  const { data, headers } = await request<Transaction[]>(`/transactions?${query}`);
  const total = Number(headers.get('X-Total-Count') ?? '0');
  return { transactions: data, total: Number.isFinite(total) ? total : 0 };
}

/** Builds the CSV download URL for a wallet, including the active datetime filter. */
export function exportTransactionsUrl(walletId: string, range: TransactionRange = {}): string {
  const query = new URLSearchParams({ walletId });
  if (range.from) query.set('from', range.from);
  if (range.to) query.set('to', range.to);
  return `${API_URL}/transactions/export?${query}`;
}
