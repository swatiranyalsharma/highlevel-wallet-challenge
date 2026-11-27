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

/** Loads one page of transactions and the total from X-Total-Count. */
export async function listTransactions(params: {
  walletId: string;
  skip: number;
  limit: number;
  sortBy: SortBy;
  order: SortOrder;
}): Promise<{ transactions: Transaction[]; total: number }> {
  const query = new URLSearchParams({
    walletId: params.walletId,
    skip: String(params.skip),
    limit: String(params.limit),
    sortBy: params.sortBy,
    order: params.order,
  });
  const { data, headers } = await request<Transaction[]>(`/transactions?${query}`);
  const total = Number(headers.get('X-Total-Count') ?? '0');
  return { transactions: data, total: Number.isFinite(total) ? total : 0 };
}

/** Builds the CSV download URL for a wallet. */
export function exportTransactionsUrl(walletId: string): string {
  return `${API_URL}/transactions/export?walletId=${encodeURIComponent(walletId)}`;
}
