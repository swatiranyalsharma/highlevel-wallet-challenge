import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ApiError, WALLET_ID_KEY } from '../api/client';
import { SkeletonRows } from '../components/SkeletonRows';
import { TxnTable } from '../components/TxnTable';
import { useToast } from '../components/Toast';
import { useTransactions } from '../hooks/useTransactions';
import { getWallet, type Wallet } from '../api/walletApi';
import { formatMoney } from '../utils/formatMoney';

/** Sends the user home when no wallet id is stored, otherwise shows the table. */
export function TransactionsPage() {
  const walletId = localStorage.getItem(WALLET_ID_KEY);
  if (!walletId) return <Navigate to="/" replace />;
  return <TransactionsView walletId={walletId} />;
}

/** Renders the transaction table, sort controls, pager, and CSV link. */
function TransactionsView({ walletId }: { walletId: string }) {
  const toast = useToast();
  const txns = useTransactions(walletId);
  const [wallet, setWallet] = useState<Wallet | null>(null);

  useEffect(() => {
    let active = true;
    getWallet(walletId)
      .then((next) => {
        if (active) setWallet(next);
      })
      .catch((err: unknown) => {
        if (!active) return;
        toast('error', err instanceof ApiError ? err.message : 'Could not reach the server');
      });
    return () => {
      active = false;
    };
  }, [walletId, toast]);

  useEffect(() => {
    if (txns.error) toast('error', txns.error);
  }, [txns.error, toast]);

  return (
    <section className="card stack txn-page">
      <nav className="crumb" aria-label="Breadcrumb">
        <Link to="/">Wallet</Link>
        <span aria-hidden="true">/</span>
        <span>Transactions</span>
      </nav>
      <div className="row spread txn-toolbar">
        <div>
          <h1>{wallet?.name ?? 'Transactions'}</h1>
          {wallet ? <p className="txn-balance">{formatMoney(wallet.balance)}</p> : null}
        </div>
        <a className="btn btn-outline" href={txns.exportUrl}>
          Export CSV
        </a>
      </div>
      {txns.loading ? <SkeletonRows /> : null}
      {!txns.loading && txns.rows.length === 0 ? <p className="empty-state">No transactions yet.</p> : null}
      {!txns.loading && txns.rows.length > 0 ? (
        <TxnTable rows={txns.rows} sortBy={txns.sortBy} order={txns.order} onSort={txns.onSort} />
      ) : null}
      <div className="pager">
        <span className="muted">
          Showing {txns.start}–{txns.end} of {txns.total}
        </span>
        <button type="button" disabled={!txns.canPrev} onClick={txns.prev}>
          Prev
        </button>
        <button type="button" disabled={!txns.canNext} onClick={txns.next}>
          Next
        </button>
      </div>
    </section>
  );
}
