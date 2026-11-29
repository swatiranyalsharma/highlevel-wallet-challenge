import type { ReactNode } from 'react';

type Props = {
  label: string;
  helper: string;
  error: string | null;
  children: ReactNode;
};

/** Labels a field, shows helper text, and replaces it with an error after blur. */
export function Field({ label, helper, error, children }: Props) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      <span className={error ? 'field-note error' : 'field-note'}>{error ?? helper}</span>
    </label>
  );
}
