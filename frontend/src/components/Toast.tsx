import { createContext, useCallback, useContext, useState } from 'react';
import type { ReactNode } from 'react';

type Kind = 'ok' | 'error';

type ToastItem = {
  id: number;
  kind: Kind;
  text: string;
};

type Push = (kind: Kind, text: string) => void;

const ToastContext = createContext<Push>(() => {});

/** Returns the function that shows a short success or error toast. */
export function useToast(): Push {
  return useContext(ToastContext);
}

/** Renders toasts above the page and removes each one after a few seconds. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  /** Adds a toast and schedules its removal. */
  const push = useCallback((kind: Kind, text: string) => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { id, kind, text }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((item) => (
          <p key={item.id} className={item.kind === 'ok' ? 'toast ok' : 'toast error'} role="status">
            {item.text}
          </p>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
