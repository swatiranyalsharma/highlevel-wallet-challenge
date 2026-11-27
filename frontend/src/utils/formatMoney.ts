/** Prints a money value with 4 decimal places. */
export function formatMoney(value: number): string {
  if (!Number.isFinite(value)) return '';
  const sign = value < 0 ? '-' : '';
  return `${sign}${Math.abs(value).toFixed(4)}`;
}
