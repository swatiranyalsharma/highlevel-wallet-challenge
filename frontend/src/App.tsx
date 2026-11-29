import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { RATE_LIMITED_EVENT, type RateLimitedDetail } from './api/client';
import { ProductBlurb } from './components/ProductBlurb';
import { ToastProvider } from './components/Toast';
import { BusyPage } from './pages/BusyPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { WalletPage } from './pages/WalletPage';

/** Renders the wallet page and the transactions page. */
export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <RateLimitRedirect />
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
                <Route path="/busy" element={<BusyPage />} />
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

/** Sends the user to the "come back later" page whenever the API answers 429. */
function RateLimitRedirect() {
  const navigate = useNavigate();
  useEffect(() => {
    function onRateLimited(event: Event) {
      const { retryAfter } = (event as CustomEvent<RateLimitedDetail>).detail;
      // An absolute time, so a reload of /busy keeps counting down instead of starting over.
      navigate(`/busy?until=${Date.now() + retryAfter * 1000}`, { replace: true });
    }
    window.addEventListener(RATE_LIMITED_EVENT, onRateLimited);
    return () => window.removeEventListener(RATE_LIMITED_EVENT, onRateLimited);
  }, [navigate]);
  return null;
}
