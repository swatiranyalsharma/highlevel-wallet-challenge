/** Prints a money value with 4 decimal places. */
export function formatMoney(value: number): string {
  if (!Number.isFinite(value)) return '';
  const sign = value < 0 ? '-' : '';
  return `${sign}${Math.abs(value).toFixed(4)}`;
}

/** Prints a credit with a plus and a debit with a minus, always to 4 decimals. */
export function formatSigned(type: 'CREDIT' | 'DEBIT', amount: number): string {
  const text = Math.abs(amount).toFixed(4);
  return type === 'DEBIT' ? `-${text}` : `+${text}`;
}
