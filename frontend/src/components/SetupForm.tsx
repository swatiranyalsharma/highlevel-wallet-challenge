import { useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError } from '../api/client';
import { setupWallet, type SetupResponse } from '../api/walletApi';

type Props = {
  onCreated: (wallet: SetupResponse) => void;
};

/** Collects a username and optional opening balance, then creates the wallet. */
export function SetupForm({ onCreated }: Props) {
  const [name, setName] = useState('');
  const [balance, setBalance] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  /** Submits the setup form and reports the API error. */
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const wallet = await setupWallet({ name, balance });
      onCreated(wallet);
    } catch (err) {
      setError(messageFrom(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="stack" onSubmit={onSubmit}>
      <div>
        <h1>Create a wallet</h1>
        <p className="muted">Choose a username. Initial balance is optional and starts at 0.</p>
      </div>
      <label>
        Username
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={100}
          required
          autoComplete="nickname"
        />
      </label>
      <label>
        Initial balance
        <input
          value={balance}
          onChange={(event) => setBalance(event.target.value)}
          inputMode="decimal"
          placeholder="0.0000"
        />
      </label>
      {error ? <p className="message error">{error}</p> : null}
      <button type="submit" disabled={loading}>
        {loading ? 'Submitting…' : 'Submit'}
      </button>
    </form>
  );
}

/** Returns the API error text, or a network message when the server cannot be reached. */
function messageFrom(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return 'Could not reach the server';
}
