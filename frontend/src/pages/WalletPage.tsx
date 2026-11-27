import { Link } from 'react-router-dom';
import { SetupForm } from '../components/SetupForm';
import { TransactForm } from '../components/TransactForm';
import { useWallet } from '../hooks/useWallet';
import { formatMoney } from '../utils/formatMoney';

/** Shows the setup form, or the balance and transaction form once a wallet exists. */
export function WalletPage() {
  const { walletId, wallet, loading, error, saveWallet, forgetWallet, applyBalance } = useWallet();

  if (!walletId) {
    return (
      <section className="card">
        <SetupForm onCreated={saveWallet} />
      </section>
    );
  }

  return (
    <section className="card stack">
      {loading && !wallet ? <p>Loading wallet…</p> : null}
      {error && !wallet ? (
        <div className="stack">
          <p className="message error">{error}</p>
          <button type="button" onClick={forgetWallet}>
            Create a new wallet
          </button>
        </div>
      ) : null}
      {wallet ? (
        <>
          <div>
            <p className="eyebrow">{wallet.name}</p>
            <p className="balance-label">Balance</p>
            <p className="balance">{formatMoney(wallet.balance)}</p>
          </div>
          <TransactForm walletId={wallet.id} onSuccess={applyBalance} />
          <div className="row">
            <Link to="/transactions">View transactions</Link>
            <button type="button" className="linkish" onClick={forgetWallet}>
              Use a different wallet
            </button>
          </div>
        </>
      ) : null}
    </section>
  );
}
