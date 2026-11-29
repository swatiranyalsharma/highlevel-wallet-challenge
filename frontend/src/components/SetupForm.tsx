import type { FormEvent } from 'react';
import { ApiError } from '../api/client';
import { setupWallet, type SetupResponse } from '../api/walletApi';
import { useField } from '../hooks/useField';
import { useToast } from './Toast';
import { Field } from './Field';
import { nameError, openingBalanceError } from '../utils/fields';
import { useState } from 'react';

type Props = {
  onCreated: (wallet: SetupResponse) => void;
};

/** Collects a username and optional opening balance, then creates the wallet. */
export function SetupForm({ onCreated }: Props) {
  const toast = useToast();
  const name = useField(nameError);
  const balance = useField(openingBalanceError);
  const [loading, setLoading] = useState(false);

  /** Submits the setup form and reports the API error in a toast. */
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    name.touch();
    balance.touch();
    if (name.invalid || balance.invalid) return;
    setLoading(true);
    try {
      const wallet = await setupWallet({ name: name.value, balance: balance.value });
      toast('ok', `Wallet ${wallet.name} is ready`);
      onCreated(wallet);
    } catch (err) {
      toast('error', messageFrom(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="stack" onSubmit={onSubmit} noValidate>
      <div>
        <h1>Create a wallet</h1>
        <p className="muted">Choose a username. Initial balance is optional and starts at 0.</p>
      </div>
      <Field label="Username" helper="Shown on this wallet. 1–100 characters." error={name.error}>
        <input
          value={name.value}
          onChange={(event) => name.onChange(event.target.value)}
          onBlur={name.onBlur}
          maxLength={100}
          autoComplete="nickname"
          aria-invalid={name.error ? true : undefined}
        />
      </Field>
      <Field label="Initial balance" helper="Optional. Up to 4 decimal places." error={balance.error}>
        <span className="money">
          <span aria-hidden="true">₹</span>
          <input
            value={balance.value}
            onChange={(event) => balance.onChange(event.target.value)}
            onBlur={balance.onBlur}
            inputMode="decimal"
            placeholder="0.0000"
            aria-invalid={balance.error ? true : undefined}
          />
        </span>
      </Field>
      <button type="submit" disabled={loading}>
        {loading ? <span className="spinner" aria-hidden="true" /> : null}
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
