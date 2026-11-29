import { useEffect, useState } from 'react';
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
  const { walletId, wallet, loading, error, missing, saveWallet, forgetWallet, applyBalance, retry } = useWallet();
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
      {error && !wallet && !loading && missing ? (
        <section className="card stack">
          <p className="muted">This wallet no longer exists.</p>
          <button type="button" onClick={forgetWallet}>
            Create a new wallet
          </button>
        </section>
      ) : null}
      {error && !wallet && !loading && !missing ? (
        // Temporary failure (too many requests, server or network down): keep the saved wallet.
        <section className="card stack">
          <p className="muted">Could not load your wallet. It is still saved. Try again in a moment.</p>
          <button type="button" onClick={retry}>
            Retry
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
        </>
      ) : null}
    </div>
  );
}
