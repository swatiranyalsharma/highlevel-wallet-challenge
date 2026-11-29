const MONEY_FMT = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});

/** Prints a money value with thousands separators and 4 decimal places. */
export function formatMoney(value: number): string {
  if (!Number.isFinite(value)) return '';
  const sign = value < 0 ? '-' : '';
  return `${sign}${MONEY_FMT.format(Math.abs(value))}`;
}

/** Prints a credit with a plus and a debit with a minus, with separators and 4 decimals. */
export function formatSigned(type: 'CREDIT' | 'DEBIT', amount: number): string {
  const text = MONEY_FMT.format(Math.abs(amount));
  return type === 'DEBIT' ? `-${text}` : `+${text}`;
}
