export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/$/, '');

export const WALLET_ID_KEY = 'walletId';

export class ApiError extends Error {
  status: number;

  /** Stores the HTTP status from a failed API response. */
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** Calls the API and throws ApiError when the response is not OK. */
export async function request<T>(path: string, init?: RequestInit): Promise<{ data: T; headers: Headers }> {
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
