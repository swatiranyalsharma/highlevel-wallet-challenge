import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ProductBlurb } from './components/ProductBlurb';
import { ToastProvider } from './components/Toast';
import { TransactionsPage } from './pages/TransactionsPage';
import { WalletPage } from './pages/WalletPage';

/** Renders the wallet page and the transactions page. */
export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <Frame />
      </ToastProvider>
    </BrowserRouter>
  );
}

/** Centers the wallet form, and gives the transactions table the full page. */
function Frame() {
  const fullPage = useLocation().pathname.startsWith('/transactions');
  return (
    <div className={fullPage ? 'stage stage-fill' : 'stage'}>
      <header className="brand">
        <span className="logo-plate">
          <img className="logo" src="/highlevel-logo.png" alt="HighLevel" />
        </span>
        <p className="assignment">Hiring Assignment</p>
      </header>
      {fullPage ? (
        <TransactionsPage />
      ) : (
        <div className="layout">
          <ProductBlurb />
          <div className="pane">
            <Routes>
              <Route path="/" element={<WalletPage />} />
            </Routes>
          </div>
        </div>
      )}
    </div>
  );
}
