import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SetupForm } from '../components/SetupForm';
import { TransactForm } from '../components/TransactForm';
import { RecentList } from '../components/RecentList';
import { SkeletonRows } from '../components/SkeletonRows';
import { useToast } from '../components/Toast';
import { useWallet } from '../hooks/useWallet';
import { formatMoney } from '../utils/formatMoney';

/** Shows the setup form, or the balance and transaction form once a wallet exists. */
export function WalletPage() {
  const toast = useToast();
  const { walletId, wallet, loading, error, saveWallet, forgetWallet, applyBalance } = useWallet();
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (error) toast('error', error);
  }, [error, toast]);

  if (!walletId) {
    return (
      <section className="card">
        <SetupForm onCreated={saveWallet} />
      </section>
    );
  }

  return (
    <div className="stack">
      {loading && !wallet ? (
        <section className="card">
          <SkeletonRows count={3} />
        </section>
      ) : null}
      {error && !wallet ? (
        <section className="card stack">
          <button type="button" onClick={forgetWallet}>
            Create a new wallet
          </button>
        </section>
      ) : null}
      {wallet ? (
        <>
          <section className="card stat">
            <p className="kicker">Wallet</p>
            <h1 className="wallet-name">{wallet.name}</h1>
            <p className="kicker">Balance</p>
            <p className="stat-value">{formatMoney(wallet.balance)}</p>
          </section>
          <section className="card">
            <TransactForm
              walletId={wallet.id}
              onSuccess={(balance) => {
                applyBalance(balance);
                setVersion((current) => current + 1);
              }}
            />
          </section>
          <RecentList walletId={wallet.id} version={version} />
          <Link to="/transactions">View transactions</Link>
        </>
      ) : null}
    </div>
  );
}
