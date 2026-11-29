import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { listTransactions, type Transaction } from '../api/transactionApi';
import { formatDate } from '../utils/formatDate';
import { formatSigned } from '../utils/formatMoney';
import { SkeletonRows } from './SkeletonRows';
import { useToast } from './Toast';

type Props = {
  walletId: string;
  version: number;
};

/** Shows the five newest transactions for the open wallet. */
export function RecentList({ walletId, version }: Props) {
  const toast = useToast();
  const [rows, setRows] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    listTransactions({ walletId, skip: 0, limit: 5, sortBy: 'date', order: 'DESC' })
      .then((result) => {
        if (active) setRows(result.transactions);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setRows([]);
        toast('error', err instanceof ApiError ? err.message : 'Could not reach the server');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [walletId, version, toast]);

  return (
    <section className="card stack">
      <div className="row spread">
        <h2>Recent</h2>
        <Link to="/transactions">View all</Link>
      </div>
      {loading ? <SkeletonRows count={3} /> : null}
      {!loading && rows.length === 0 ? <p className="empty-state">No transactions yet.</p> : null}
      {!loading && rows.length > 0 ? (
        <ul className="recent">
          {rows.map((row) => (
            <li key={row.id}>
              <span>
                <strong>{row.description}</strong>
                <span className="muted">{formatDate(row.date)}</span>
              </span>
              <span className={row.type === 'CREDIT' ? 'amt plus' : 'amt minus'}>
                {formatSigned(row.type, row.amount)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
