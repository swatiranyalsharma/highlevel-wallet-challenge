import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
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
  // Exact match, so /transactions/anything falls through to the catch-all redirect below.
  const fullPage = /^\/transactions\/?$/.test(useLocation().pathname);
  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <img className="logo" src="/highlevel-logo.png" alt="HighLevel" />
          <p className="assignment">Hiring Assignment</p>
        </div>
      </header>
      <div className={fullPage ? 'stage stage-fill' : 'stage'}>
        {fullPage ? (
          <TransactionsPage />
        ) : (
          <div className="layout">
            <ProductBlurb />
            <div className="pane">
              <Routes>
                <Route path="/" element={<WalletPage />} />
                {/* Any unknown path (e.g. /foo) goes home instead of rendering an empty pane. */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
