import { Link, Navigate } from 'react-router-dom';
import { WALLET_ID_KEY } from '../api/client';
import { TxnTable } from '../components/TxnTable';
import { useTransactions } from '../hooks/useTransactions';

/** Sends the user home when no wallet id is stored, otherwise shows the table. */
export function TransactionsPage() {
  const walletId = localStorage.getItem(WALLET_ID_KEY);
  if (!walletId) return <Navigate to="/" replace />;
  return <TransactionsView walletId={walletId} />;
}

/** Renders the transaction table, sort controls, pager, and CSV link. */
function TransactionsView({ walletId }: { walletId: string }) {
  const txns = useTransactions(walletId);

  return (
    <section className="card stack">
      <div className="row spread">
        <div>
          <h1>Transactions</h1>
          <p className="muted">{txns.total} total</p>
        </div>
        <a className="btn" href={txns.exportUrl}>
          Export CSV
        </a>
      </div>
      {txns.error ? <p className="message error">{txns.error}</p> : null}
      {txns.loading ? <p>Loading transactions…</p> : null}
      <TxnTable rows={txns.rows} sortBy={txns.sortBy} order={txns.order} onSort={txns.onSort} />
      <div className="row">
        <button type="button" disabled={!txns.canPrev} onClick={txns.prev}>
          Prev
        </button>
        <span className="muted">
          Page {txns.page} of {txns.pages}
        </span>
        <button type="button" disabled={!txns.canNext} onClick={txns.next}>
          Next
        </button>
      </div>
      <Link to="/">Back</Link>
    </section>
  );
}
