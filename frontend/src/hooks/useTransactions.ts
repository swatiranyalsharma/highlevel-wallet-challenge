import { useEffect, useState } from 'react';
import { ApiError } from '../api/client';
import {
  exportTransactionsUrl,
  listTransactions,
  type SortBy,
  type SortOrder,
  type Transaction,
} from '../api/transactionApi';

const PAGE_SIZE = 10;

/** Loads a page of transactions and tracks sort and pagination. */
export function useTransactions(walletId: string) {
  const [rows, setRows] = useState<Transaction[]>([]);
  const [total, setTotal] = useState(0);
  const [skip, setSkip] = useState(0);
  const [sortBy, setSortBy] = useState<SortBy>('date');
  const [order, setOrder] = useState<SortOrder>('DESC');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    listTransactions({ walletId, skip, limit: PAGE_SIZE, sortBy, order })
      .then((result) => {
        if (!active) return;
        setRows(result.transactions);
        setTotal(result.total);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setRows([]);
        setError(err instanceof ApiError ? err.message : 'Could not reach the server');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [walletId, skip, sortBy, order]);

  /** Sorts by a column, or flips the direction when that column is already selected. */
  function onSort(column: SortBy) {
    setSkip(0);
    if (sortBy === column) {
      setOrder((current) => (current === 'ASC' ? 'DESC' : 'ASC'));
      return;
    }
    setSortBy(column);
    setOrder('DESC');
  }

  const page = Math.floor(skip / PAGE_SIZE) + 1;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const start = total === 0 ? 0 : skip + 1;
  const end = total === 0 ? 0 : Math.min(skip + rows.length, total);

  return {
    rows,
    total,
    start,
    end,
    loading,
    error,
    sortBy,
    order,
    page,
    pages,
    onSort,
    canPrev: !loading && skip > 0,
    canNext: !loading && skip + PAGE_SIZE < total,
    /** Moves back one page. */
    prev: () => setSkip((value) => Math.max(0, value - PAGE_SIZE)),
    /** Moves forward one page. */
    next: () => setSkip((value) => value + PAGE_SIZE),
    exportUrl: exportTransactionsUrl(walletId),
  };
}
