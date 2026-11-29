import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ApiError, WALLET_ID_KEY } from '../api/client';
import { SkeletonRows } from '../components/SkeletonRows';
import { TxnTable } from '../components/TxnTable';
import { DateRangePicker } from '../components/DateRangePicker';
import { ArrowLeftIcon, ChevronLeftIcon, ChevronRightIcon, DownloadIcon } from '../components/Icons';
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

  const showSkeleton = txns.loading && txns.rows.length === 0;
  const isEmpty = !txns.loading && txns.rows.length === 0;
  const exportDisabled = Boolean(txns.rangeError) || txns.total === 0;

  return (
    <section className="card txn-page">
      <nav className="crumb" aria-label="Breadcrumb">
        <Link to="/" className="crumb-back">
          <ArrowLeftIcon size={14} />
          Wallet
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Transactions</span>
      </nav>

      <header className="txn-head">
        <div>
          <p className="kicker">Transactions</p>
          {wallet ? <h1>{wallet.name}</h1> : <div className="skeleton-text skeleton-title" aria-hidden="true" />}
        </div>
        <div className="txn-balance-box">
          <p className="kicker">Current balance</p>
          {wallet ? (
            <p className="txn-balance">{formatMoney(wallet.balance)}</p>
          ) : (
            <div className="skeleton-text skeleton-balance" aria-hidden="true" />
          )}
        </div>
      </header>

      <div className="txn-toolbar">
        <p className="txn-count" aria-live="polite">
          {txns.loading && txns.rows.length === 0
            ? 'Loading…'
            : `${txns.total.toLocaleString()} ${txns.total === 1 ? 'transaction' : 'transactions'}`}
        </p>
        <div className="txn-actions">
          <DateRangePicker from={txns.from} to={txns.to} onChange={txns.setRange} />
          <a
            className={exportDisabled ? 'btn btn-secondary is-disabled' : 'btn btn-secondary'}
            href={exportDisabled ? undefined : txns.exportUrl}
            aria-disabled={exportDisabled ? true : undefined}
          >
            <DownloadIcon />
            Export CSV
          </a>
        </div>
      </div>

      <div className="txn-body">
        {showSkeleton ? <SkeletonRows count={6} /> : null}

        {isEmpty ? (
          <div className="empty-state">
            {txns.hasRange ? (
              <>
                <p className="empty-title">No transactions in this date range</p>
                <p className="muted">Try a wider range or clear the filter.</p>
                <button type="button" className="btn btn-outline" onClick={txns.clearRange}>
                  Clear dates
                </button>
              </>
            ) : (
              <>
                <p className="empty-title">No transactions yet</p>
                <p className="muted">Credits and debits you make will show up here.</p>
                <Link to="/" className="btn btn-outline">
                  Make a transaction
                </Link>
              </>
            )}
          </div>
        ) : null}

        {txns.rows.length > 0 ? (
          <div className={txns.loading ? 'is-refreshing' : undefined} aria-busy={txns.loading}>
            <TxnTable rows={txns.rows} sortBy={txns.sortBy} order={txns.order} onSort={txns.onSort} />
          </div>
        ) : null}
      </div>

      {txns.total > 0 ? (
        <div className="pager">
          <span className="muted">
            Showing <strong>{txns.start}</strong>–<strong>{txns.end}</strong> of <strong>{txns.total.toLocaleString()}</strong>
          </span>
          <div className="pager-nav">
            <button type="button" className="btn btn-secondary" disabled={!txns.canPrev} onClick={txns.prev} aria-label="Previous page">
              <ChevronLeftIcon />
              Prev
            </button>
            <span className="pager-page" aria-live="polite">
              Page {txns.page} of {txns.pages}
            </span>
            <button type="button" className="btn btn-secondary" disabled={!txns.canNext} onClick={txns.next} aria-label="Next page">
              Next
              <ChevronRightIcon />
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
