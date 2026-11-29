import { useState } from 'react';

/** Tracks one input and shows its error only after blur or an attempted submit. */
export function useField(validate: (value: string) => string | null, initial = '') {
  const [value, setValue] = useState(initial);
  const [touched, setTouched] = useState(false);
  const problem = validate(value);

  return {
    value,
    error: touched ? problem : null,
    invalid: problem !== null,
    onBlur: () => setTouched(true),
    onChange: (next: string) => setValue(next),
    touch: () => setTouched(true),
    reset: () => {
      setValue('');
      setTouched(false);
    },
  };
}
