import { request } from './client';

export type Wallet = {
  id: string;
  balance: number;
  name: string;
  date: string;
};

export type SetupResponse = Wallet & {
  transactionId: string;
};

export type TransactResponse = {
  balance: number;
  transactionId: string;
};

/** Creates a wallet. Omits balance when the field is left blank. */
export async function setupWallet(input: { name: string; balance?: string }, idempotencyKey?: string): Promise<SetupResponse> {
  const payload: { name: string; balance?: string } = { name: input.name };
  if (input.balance !== undefined && input.balance.trim() !== '') {
    payload.balance = input.balance.trim();
  }
  const { data } = await request<SetupResponse>('/setup', {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
  });
  return data;
}

/** Loads one wallet by id. */
export async function getWallet(id: string): Promise<Wallet> {
  const { data } = await request<Wallet>(`/wallet/${encodeURIComponent(id)}`);
  return data;
}

/** Posts a credit or debit. A debit amount is already negative. */
export async function transact(
  walletId: string,
  input: { amount: string; description: string },
  idempotencyKey?: string,
): Promise<TransactResponse> {
  const { data } = await request<TransactResponse>(`/transact/${encodeURIComponent(walletId)}`, {
    method: 'POST',
    body: JSON.stringify(input),
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
  });
  return data;
}
