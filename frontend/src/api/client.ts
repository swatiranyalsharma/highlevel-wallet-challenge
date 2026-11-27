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
  const body = text ? (JSON.parse(text) as { error?: string }) : {};
  if (!res.ok) {
    throw new ApiError(res.status, body.error || 'Request failed');
  }
  return { data: body as T, headers: res.headers };
}
