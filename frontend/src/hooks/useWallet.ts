import { useEffect, useState } from 'react';
import { ApiError, WALLET_ID_KEY } from '../api/client';
import { getWallet, type Wallet } from '../api/walletApi';

/** Loads the saved wallet and exposes setup, reset, and balance updates. */
export function useWallet() {
  const [walletId, setWalletId] = useState<string | null>(() => localStorage.getItem(WALLET_ID_KEY));
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem(WALLET_ID_KEY)));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!walletId) return;
    let active = true;
    setLoading(true);
    getWallet(walletId)
      .then((next) => {
        if (!active) return;
        setWallet(next);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setWallet(null);
        setError(err instanceof ApiError ? err.message : 'Could not reach the server');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [walletId]);

  /** Stores a newly created wallet id and shows that wallet. */
  function saveWallet(created: Wallet) {
    localStorage.setItem(WALLET_ID_KEY, created.id);
    setWallet(created);
    setWalletId(created.id);
    setError(null);
  }

  /** Clears the saved wallet so the setup form shows again. */
  function forgetWallet() {
    localStorage.removeItem(WALLET_ID_KEY);
    setWalletId(null);
    setWallet(null);
    setError(null);
  }

  /** Replaces the displayed balance after a successful transaction. */
  function applyBalance(balance: number) {
    setWallet((current) => (current ? { ...current, balance } : current));
  }

  return { walletId, wallet, loading, error, saveWallet, forgetWallet, applyBalance };
}
