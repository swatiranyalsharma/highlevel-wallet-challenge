const MONEY = /^\d+(\.\d{1,4})?$/;
const MAX_AMOUNT = 1_000_000_000;

/** Returns a username error, or null when the value is acceptable. */
export function nameError(value: string): string | null {
  const name = value.trim();
  if (!name) return 'Username is required';
  if (name.length > 100) return 'Use 100 characters or fewer';
  return null;
}

/** Returns an error for an optional opening balance. */
export function openingBalanceError(value: string): string | null {
  const amount = value.trim();
  if (!amount) return null;
  if (!MONEY.test(amount)) return 'Use a number with at most 4 decimal places';
  if (Number(amount) > MAX_AMOUNT) return 'Amount is too large';
  return null;
}

/** Returns an error for a credit or debit amount greater than zero. */
export function amountError(value: string): string | null {
  const amount = value.trim();
  if (!amount) return 'Amount is required';
  if (!MONEY.test(amount) || Number(amount) === 0) return 'Enter an amount greater than 0, with at most 4 decimals';
  if (Number(amount) > MAX_AMOUNT) return 'Amount is too large';
  return null;
}

/** Returns an error for a transaction description. */
export function descriptionError(value: string): string | null {
  const description = value.trim();
  if (!description) return 'Description is required';
  if (description.length > 255) return 'Use 255 characters or fewer';
  return null;
}
