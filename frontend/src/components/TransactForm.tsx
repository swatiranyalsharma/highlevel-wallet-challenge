import { useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError } from '../api/client';
import { transact } from '../api/walletApi';
import { useField } from '../hooks/useField';
import { amountError, descriptionError } from '../utils/fields';
import { Field } from './Field';
import { useToast } from './Toast';

type Direction = 'CREDIT' | 'DEBIT';

type Props = {
  walletId: string;
  onSuccess: (balance: number) => void;
};

/** Collects an amount, a credit or debit choice, and a description. */
export function TransactForm({ walletId, onSuccess }: Props) {
  const toast = useToast();
  const amount = useField(amountError);
  const description = useField(descriptionError);
  const [direction, setDirection] = useState<Direction>('CREDIT');
  const [loading, setLoading] = useState(false);

  /** Submits the signed amount and toasts success or the insufficient-balance error. */
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    amount.touch();
    description.touch();
    if (amount.invalid || description.invalid) return;
    setLoading(true);
    try {
      const result = await transact(walletId, {
        amount: signedAmount(amount.value, direction),
        description: description.value.trim(),
      });
      amount.reset();
      description.reset();
      toast('ok', direction === 'CREDIT' ? 'Credit saved' : 'Debit saved');
      onSuccess(result.balance);
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        toast('error', 'Insufficient balance');
      } else if (err instanceof ApiError) {
        toast('error', err.message);
      } else {
        toast('error', 'Could not reach the server');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="stack" onSubmit={onSubmit} noValidate>
      <div className="toggle" role="group" aria-label="Transaction type">
        <button
          type="button"
          data-kind="credit"
          aria-pressed={direction === 'CREDIT'}
          onClick={() => setDirection('CREDIT')}
        >
          Credit
        </button>
        <button
          type="button"
          data-kind="debit"
          aria-pressed={direction === 'DEBIT'}
          onClick={() => setDirection('DEBIT')}
        >
          Debit
        </button>
      </div>
      <Field label="Amount" helper="Up to 4 decimal places." error={amount.error}>
        <span className="money">
          <span aria-hidden="true">₹</span>
          <input
            value={amount.value}
            onChange={(event) => amount.onChange(event.target.value)}
            onBlur={amount.onBlur}
            inputMode="decimal"
            placeholder="0.0000"
            aria-invalid={amount.error ? true : undefined}
          />
        </span>
      </Field>
      <Field label="Description" helper="1–255 characters." error={description.error}>
        <input
          value={description.value}
          onChange={(event) => description.onChange(event.target.value)}
          onBlur={description.onBlur}
          maxLength={255}
          aria-invalid={description.error ? true : undefined}
        />
      </Field>
      <button type="submit" disabled={loading}>
        {loading ? <span className="spinner" aria-hidden="true" /> : null}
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
