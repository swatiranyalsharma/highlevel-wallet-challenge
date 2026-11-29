import type { Readable } from 'stream';
import type { Money } from './common/money';

export type SortBy = 'date' | 'amount';
export type SortOrder = 'ASC' | 'DESC';
export type TransactionType = 'CREDIT' | 'DEBIT';

/** Opaque connection handle. Repositories unwrap it; services only pass it through. */
export interface IDbSession {
  readonly brand: 'db-session';
}

export interface WalletResponse {
  id: string;
  balance: number;
  name: string;
  date: string;
}

export interface SetupResponse extends WalletResponse {
  transactionId: string;
}

export interface TransactResponse {
  balance: number;
  transactionId: string;
}

/** A parsed POST /setup request. */
export interface SetupInput {
  name: string;
  balance: Money;
  idempotencyKey?: string;
}

/** A parsed POST /transact/:walletId request. */
export interface TransactInput {
  walletId: string;
  amount: Money;
  description: string;
  idempotencyKey?: string;
}

/** A service result plus whether it was replayed from an earlier request with the same Idempotency-Key. */
export interface Idempotent<T> {
  result: T;
  replayed: boolean;
}

export interface TransactionResponse {
  id: string;
  walletId: string;
  amount: number;
  balance: number;
  description: string;
  date: string;
  type: TransactionType;
}

export interface WalletRecord {
  id: string;
  name: string;
  balance: string;
  createdAt: Date | string;
}

export interface TransactionRecord {
  id: string;
  walletId: string;
  amount: string;
  balance: string;
  description: string;
  createdAt: Date | string;
  type: TransactionType;
}

export interface NewTransaction {
  walletId: string;
  amount: string;
  balance: string;
  description: string;
  type: TransactionType;
  idempotencyKey?: string;
}

export interface ListTransactionsQuery {
  walletId: string;
  skip: number;
  limit: number;
  sortBy: SortBy;
  order: SortOrder;
  from?: Date;
  to?: Date;
}

export interface ListTransactionsResult {
  total: number;
  transactions: TransactionResponse[];
}

export interface TransactionCsvRow {
  created_at: Date | string;
  description: string;
  type: string;
  amount: string | number;
  balance: string | number;
}

export interface IWalletRepository {
  runInTransaction<T>(work: (session: IDbSession) => Promise<T>): Promise<T>;
  /** Returns the new wallet id, or null when the username or idempotencyKey already belongs to a wallet. */
  insert(session: IDbSession, name: string, balance: string, idempotencyKey?: string): Promise<string | null>;
  findByIdempotencyKey(session: IDbSession, key: string): Promise<WalletRecord | null>;
  findById(id: string): Promise<WalletRecord | null>;
  findInSession(session: IDbSession, id: string): Promise<WalletRecord | null>;
  lockBalance(session: IDbSession, id: string): Promise<string | null>;
  updateBalance(session: IDbSession, id: string, balance: string): Promise<void>;
}

export interface ITransactionRepository {
  insert(session: IDbSession, input: NewTransaction): Promise<string>;
  findByIdempotencyKey(session: IDbSession, walletId: string, key: string): Promise<TransactionRecord | null>;
  findFirstByWallet(session: IDbSession, walletId: string): Promise<TransactionRecord | null>;
  countByWallet(walletId: string, from?: Date, to?: Date): Promise<number>;
  listByWallet(query: ListTransactionsQuery): Promise<TransactionRecord[]>;
  streamByWallet(walletId: string, from?: Date, to?: Date): Readable;
}
