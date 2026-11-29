export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/$/, '');

export const WALLET_ID_KEY = 'walletId';

/** Fired on window when the API answers 429. The app listens and shows the "come back later" page. */
export const RATE_LIMITED_EVENT = 'wallet:rate-limited';
export type RateLimitedDetail = { retryAfter: number };

export class ApiError extends Error {
  status: number;

  /** Stores the HTTP status from a failed API response. */
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

type ApiResponse<T> = { data: T; headers: Headers };

// GETs still waiting for a response, by path. React StrictMode runs effects twice in development,
// and two components can ask for the same data at once; both then share one network request.
const inflight = new Map<string, Promise<ApiResponse<unknown>>>();

/** Calls the API and throws ApiError when the response is not OK. Identical concurrent GETs share one request. */
export function request<T>(path: string, init?: RequestInit): Promise<ApiResponse<T>> {
  const method = (init?.method ?? 'GET').toUpperCase();
  if (method !== 'GET') return send<T>(path, init);
  const pending = inflight.get(path);
  if (pending) return pending as Promise<ApiResponse<T>>;
  const next = send<T>(path, init).finally(() => inflight.delete(path));
  inflight.set(path, next);
  return next;
}

/** Sends one request and parses the JSON response. */
async function send<T>(path: string, init?: RequestInit): Promise<ApiResponse<T>> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  const text = await res.text();
  const body = parseJson(text);
  if (!res.ok) {
    // A proxy error page (e.g. Railway's HTML 502) has no JSON body; report the real status instead.
    const message = body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
      ? body.error
      : `Server error (${res.status}${res.statusText ? ` ${res.statusText}` : ''})`;
    if (res.status === 429) {
      // Retry-After is in seconds (exposed by the API's CORS config). Fall back to a minute.
      const retryAfter = Number(res.headers.get('Retry-After')) || 60;
      window.dispatchEvent(new CustomEvent<RateLimitedDetail>(RATE_LIMITED_EVENT, { detail: { retryAfter } }));
    }
    throw new ApiError(res.status, message);
  }
  if (body === INVALID) {
    throw new ApiError(res.status, 'Unexpected response from the server');
  }
  return { data: (body ?? {}) as T, headers: res.headers };
}

const INVALID = Symbol('invalid-json');

/** Parses a JSON body. Returns null for an empty body and INVALID for non-JSON such as an HTML error page. */
function parseJson(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return INVALID;
  }
}
