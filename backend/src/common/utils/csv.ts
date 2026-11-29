/** Characters that make Excel, Google Sheets, or LibreOffice treat a cell as a formula. */
const FORMULA_START = /^[=+\-@\t\r]/;

/** Quotes a CSV cell when it contains a comma, quote, or line break. */
export function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

/**
 * Prevents CSV formula injection in user-entered text. A cell starting with
 * =, +, -, @, tab, or carriage return gets a leading ' so spreadsheets show it
 * as text instead of running it (OWASP "CSV Injection").
 *
 * Use it only on free-text cells. Server-generated numbers such as a debit
 * amount of -50.0000 must stay numeric.
 */
export function csvText(value: string): string {
  return FORMULA_START.test(value) ? `'${value}` : value;
}
