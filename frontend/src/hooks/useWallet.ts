import { useEffect, useRef, useState } from 'react';
import { ApiError, WALLET_ID_KEY } from '../api/client';
import { getWallet, type Wallet } from '../api/walletApi';

/** Loads the saved wallet and exposes setup, reset, and balance updates. */
export function useWallet() {
  const [walletId, setWalletId] = useState<string | null>(() => localStorage.getItem(WALLET_ID_KEY));
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(WALLET_ID_KEY)));
  const [error, setError] = useState<string | null>(null);
  // True only when the server says this wallet does not exist. A 429, 5xx or network error is temporary
  // and must not lead the user to throw away a wallet that is still there.
  const [missing, setMissing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Id of the wallet already in state, so the effect skips a GET for data it already has (e.g. right after setup).
  const loadedId = useRef<string | null>(null);

  useEffect(() => {
    if (!walletId || loadedId.current === walletId) return;
    let active = true;
    setLoading(true);
    getWallet(walletId)
      .then((next) => {
        if (!active) return;
        loadedId.current = next.id;
        setWallet(next);
        setError(null);
        setMissing(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setWallet(null);
        setError(err instanceof ApiError ? err.message : 'Could not reach the server');
        // 400 is a malformed saved id, 404 a wallet that is gone. Both mean this id will never load.
        setMissing(err instanceof ApiError && (err.status === 404 || err.status === 400));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [walletId, attempt]);

  /** Stores a newly created wallet id and shows that wallet. */
  function saveWallet(created: Wallet) {
    localStorage.setItem(WALLET_ID_KEY, created.id);
    loadedId.current = created.id;
    setWallet(created);
    setWalletId(created.id);
    setError(null);
    setMissing(false);
  }

  /** Clears the saved wallet so the setup form shows again. */
  function forgetWallet() {
    localStorage.removeItem(WALLET_ID_KEY);
    loadedId.current = null;
    setWalletId(null);
    setWallet(null);
    setError(null);
    setMissing(false);
  }

  /** Loads the saved wallet again after a temporary error. */
  function retry() {
    setAttempt((current) => current + 1);
  }

  /** Replaces the displayed balance after a successful transaction. */
  function applyBalance(balance: number) {
    setWallet((current) => (current ? { ...current, balance } : current));
  }

  return { walletId, wallet, loading, error, missing, saveWallet, forgetWallet, applyBalance, retry };
}
