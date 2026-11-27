import { useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError } from '../api/client';
import { transact } from '../api/walletApi';

type Direction = 'CREDIT' | 'DEBIT';

type Props = {
  walletId: string;
  onSuccess: (balance: number) => void;
};

/** Collects an amount, a credit or debit choice, and a description. */
export function TransactForm({ walletId, onSuccess }: Props) {
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [direction, setDirection] = useState<Direction>('CREDIT');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  /** Submits the signed amount and shows success or the insufficient-balance error. */
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const signed = signedAmount(amount, direction);
      const result = await transact(walletId, { amount: signed, description: description.trim() });
      setAmount('');
      setDescription('');
      setMessage('Transaction saved.');
      onSuccess(result.balance);
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setError('Insufficient balance');
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Could not reach the server');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="stack" onSubmit={onSubmit}>
      <div className="toggle" role="group" aria-label="Transaction type">
        <button
          type="button"
          aria-pressed={direction === 'CREDIT'}
          onClick={() => setDirection('CREDIT')}
        >
          Credit
        </button>
        <button
          type="button"
          aria-pressed={direction === 'DEBIT'}
          onClick={() => setDirection('DEBIT')}
        >
          Debit
        </button>
      </div>
      <label>
        Amount
        <input
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          inputMode="decimal"
          placeholder="0.0000"
          required
        />
      </label>
      <label>
        Description
        <input
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={255}
          required
        />
      </label>
      {message ? <p className="message ok">{message}</p> : null}
      {error ? <p className="message error">{error}</p> : null}
      <button type="submit" disabled={loading}>
        {loading ? 'Submitting…' : 'Submit'}
      </button>
    </form>
  );
}

/** Makes a debit negative and a credit positive, ignoring any sign the user typed. */
function signedAmount(raw: string, direction: Direction): string {
  const trimmed = raw.trim().replace(/^\+/, '');
  const absolute = trimmed.startsWith('-') ? trimmed.slice(1) : trimmed;
  return direction === 'DEBIT' ? `-${absolute}` : absolute;
}
