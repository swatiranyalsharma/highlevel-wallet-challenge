import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { TransactionsPage } from './pages/TransactionsPage';
import { WalletPage } from './pages/WalletPage';

/** Renders the wallet page and the transactions page. */
export default function App() {
  return (
    <BrowserRouter>
      <div className="wrap">
        <header className="top">
          <p className="brand">Wallet</p>
        </header>
        <Routes>
          <Route path="/" element={<WalletPage />} />
          <Route path="/transactions" element={<TransactionsPage />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
