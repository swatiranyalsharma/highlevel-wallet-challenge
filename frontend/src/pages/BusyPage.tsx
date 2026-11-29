import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

/** Shown after a 429: asks the user to come back later and counts down the API's Retry-After. */
export function BusyPage() {
  const [params] = useSearchParams();
  const until = Number(params.get('until')) || Date.now() + 60_000;
  const [left, setLeft] = useState(() => secondsUntil(until));

  useEffect(() => {
    setLeft(secondsUntil(until));
    const timer = window.setInterval(() => setLeft(secondsUntil(until)), 1000);
    return () => window.clearInterval(timer);
  }, [until]);

  return (
    <section className="card stack">
      <div>
        <p className="kicker">Too many requests</p>
        <h1>Please come back later</h1>
        <p className="muted">
          We received too many requests in a short time. Your wallet is safe and still saved on this device.
        </p>
      </div>
      {left > 0 ? (
        <p className="muted" aria-live="polite">You can try again in {formatWait(left)}.</p>
      ) : (
        <Link to="/" className="btn">
          Back to my wallet
        </Link>
      )}
    </section>
  );
}

/** Whole seconds left until the given time, never negative. */
function secondsUntil(time: number): number {
  return Math.max(0, Math.ceil((time - Date.now()) / 1000));
}

/** Formats seconds as "45 seconds" or "2 min 5 s". */
function formatWait(seconds: number): string {
  if (seconds < 60) return `${seconds} second${seconds === 1 ? '' : 's'}`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`;
}
