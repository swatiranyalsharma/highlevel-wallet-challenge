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
  const [from, setFromValue] = useState('');
  const [to, setToValue] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const rangeError = from && to && new Date(from).getTime() > new Date(to).getTime() ? 'From must be before To' : null;
  const fromIso = from ? new Date(from).toISOString() : undefined;
  const toIso = to ? endOfMinute(to).toISOString() : undefined;

  useEffect(() => {
    if (rangeError) {
      setRows([]);
      setTotal(0);
      setLoading(false);
      setError(rangeError);
      return;
    }
    let active = true;
    setLoading(true);
    listTransactions({ walletId, skip, limit: PAGE_SIZE, sortBy, order, from: fromIso, to: toIso })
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
  }, [walletId, skip, sortBy, order, fromIso, toIso, rangeError]);

  /** Sets both datetime bounds at once and returns to the first page. */
  function setRange(nextFrom: string, nextTo: string) {
    setSkip(0);
    setFromValue(nextFrom);
    setToValue(nextTo);
  }

  /** Clears both datetime bounds. */
  function clearRange() {
    setSkip(0);
    setFromValue('');
    setToValue('');
  }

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
    exportUrl: exportTransactionsUrl(walletId, { from: fromIso, to: toIso }),
    from,
    to,
    setRange,
    hasRange: Boolean(from || to),
    clearRange,
    rangeError,
  };
}

/** Treats a datetime-local value as the end of that minute so the bound stays inclusive. */
function endOfMinute(value: string): Date {
  const date = new Date(value);
  if (value.length === 16) date.setSeconds(59, 999);
  return date;
}
