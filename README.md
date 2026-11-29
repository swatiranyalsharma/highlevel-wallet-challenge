# Wallet Management System

A full-stack wallet application built for the HighLevel Full Stack Dev Hiring Challenge. It provides APIs to create wallets, credit or debit money, view transaction history, and export transactions as CSV, plus a 2-page React UI.

**Tech stack:** Node.js, Express, TypeScript, MySQL 8, React (Vite), decimal.js, Redis (optional).

## 1. Hosted application

| Service | URL |
| --- | --- |
| Frontend (UI) | https://web-production-c1a55ddc.up.railway.app |
| Swagger (try every endpoint live) | https://api-production-23d4c775.up.railway.app/docs/ |
| Health check | https://api-production-23d4c775.up.railway.app/health |

There is no authentication on the hosted APIs, as the brief requires. A wallet is identified by its id, a random UUID that cannot be guessed.

## 2. API endpoints

All examples call the hosted API. Locally, replace the base URL with `http://localhost:3000`.

```bash
API=https://api-production-23d4c775.up.railway.app
```

Request and response bodies are JSON. Field names follow the brief exactly. Ids are random UUID strings (see 4.2, *Public ids*) and `date` is an ISO timestamp (a serialized JS `Date`). The brief's field list says `_id: Transaction id` while its JSON examples use `id`; the API returns `id` to match every example.

### 2.1 Create wallet: `POST /setup`

```bash
curl -s -X POST $API/setup \
  -H "Content-Type: application/json" \
  -d '{"balance": 20.5612, "name": "Hello world"}'
```

```json
{ "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7", "balance": 20.5612, "transactionId": "5b2f8d3a-91c4-4e6b-8a0f-2d7e1c4b9a63", "name": "Hello world", "date": "2026-11-29T10:30:00.123Z" }
```

- `name`: the username. Required, trimmed, 1–100 characters, and unique, ignoring case and accents (`Ada`, `ada` and `Adá` are the same). A taken name returns `409`.
- `balance`: optional, defaults to `0`, non-negative, at most 4 decimal places.
- The wallet and its `Setup` credit transaction are created in one database transaction.

The remaining examples use the returned id:

```bash
WALLET=7c9e6679-7425-40de-944b-e07fc1f90ae7
```

### 2.2 Credit or debit: `POST /transact/:walletId`

```bash
# Credit
curl -s -X POST $API/transact/$WALLET \
  -H "Content-Type: application/json" \
  -d '{"amount": 2.4, "description": "Recharge"}'

# Debit, with an optional Idempotency-Key for safe retries
curl -s -X POST $API/transact/$WALLET \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: 3f1c2a9e-7b4d-4c8e-9a21-5d6e7f8a9b01" \
  -d '{"amount": -1.25, "description": "Coffee"}'
```

```json
{ "balance": 21.7112, "transactionId": "e1a4c7f0-3b8d-4f2a-9c65-8d0b7e3f1a24" }
```

- Positive amount = credit, negative = debit, zero is rejected, at most 4 decimal places.
- `description`: required, trimmed, 1–255 characters.
- Rejected with 422 if the balance would go negative, or a credit would exceed the 10,000,000,000.0000 cap.

### 2.3 Get wallet: `GET /wallet/:id`

```bash
curl -s $API/wallet/$WALLET
```

```json
{ "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7", "balance": 21.7112, "name": "Hello world", "date": "2026-11-29T10:30:00.123Z" }
```

### 2.4 List transactions: `GET /transactions?walletId=&skip=&limit=`

```bash
curl -s -i "$API/transactions?walletId=$WALLET&skip=0&limit=10"
curl -s "$API/transactions?walletId=$WALLET&skip=0&limit=10&sortBy=amount&order=ASC"
```

```json
[
  { "id": "e1a4c7f0-3b8d-4f2a-9c65-8d0b7e3f1a24", "walletId": "7c9e6679-7425-40de-944b-e07fc1f90ae7", "amount": -1.25, "balance": 21.7112, "description": "Coffee", "date": "2026-11-29T10:32:00.456Z", "type": "DEBIT" },
  { "id": "9d4e2b71-6a3c-4f85-b0e9-1c7a5d3f8e42", "walletId": "7c9e6679-7425-40de-944b-e07fc1f90ae7", "amount": 2.4, "balance": 22.9612, "description": "Recharge", "date": "2026-11-29T10:31:00.789Z", "type": "CREDIT" },
  { "id": "5b2f8d3a-91c4-4e6b-8a0f-2d7e1c4b9a63", "walletId": "7c9e6679-7425-40de-944b-e07fc1f90ae7", "amount": 20.5612, "balance": 20.5612, "description": "Setup", "date": "2026-11-29T10:30:00.123Z", "type": "CREDIT" }
]
```

| Query parameter | Meaning | Default |
| --- | --- | --- |
| `walletId` | Required | — |
| `skip` | Records to skip | `0` |
| `limit` | Records to return (max 100) | `10` |
| `sortBy` | `date` or `amount` (extra, for the UI) | `date` |
| `order` | `ASC` or `DESC` (extra, for the UI) | `DESC` (most recent first) |

The response is a plain array, as the brief requires. The total count is in the `X-Total-Count` header, used by the UI for pagination.

### 2.5 Export CSV: `GET /transactions/export?walletId=`

```bash
curl -s -OJ "$API/transactions/export?walletId=$WALLET"
```

Columns: `Date, Description, Type, Amount, Balance`. All transactions are streamed, so large exports use constant memory. Descriptions starting with `= + - @` are escaped so spreadsheets don't run them as formulas.

### 2.6 Status codes

| Status | Meaning |
| --- | --- |
| 200 | Success |
| 400 | Invalid body, query parameter, wallet id (not a UUID) or `Idempotency-Key` |
| 404 | Wallet not found (a well-formed UUID that matches no wallet) |
| 422 | Insufficient balance, balance limit exceeded, or `Idempotency-Key` reused with a different body |
| 429 | Rate limit exceeded (per IP, or per wallet on `/transact`); see `Retry-After` |
| 500 | Unexpected server error |

## 3. Project setup

### Prerequisites

- Node.js 22+
- MySQL 8+
- Redis (optional: shared rate limits and event streams across instances)

### Clone

```bash
git clone https://github.com/swatiranyalsharma/highlevel-wallet-challenge.git
cd highlevel-wallet-challenge
```

### Database

```bash
mysql -u root -p < schema.sql
```

Creates the `wallet` database with the `wallets`, `transactions` and `outbox_events` tables.

### Backend

```bash
cd backend
cp .env.example .env     # set DB_PASSWORD
npm install
npm run dev              # http://localhost:3000, Swagger at /docs
```

| Variable | Description | Default |
| --- | --- | --- |
| `PORT` | API port | `3000` |
| `DB_HOST` / `DB_PORT` | MySQL host and port | `127.0.0.1` / `3306` |
| `DB_USER` / `DB_PASSWORD` | MySQL credentials | `root` / empty |
| `DB_NAME` | Database name | `wallet` |
| `DB_SSL` | `true` for a public MySQL host that needs TLS | auto for Railway |
| `REDIS_URL` | Optional. Unset = in-memory rate limits and console event log | empty |
| `RATE_LIMIT_MAX` | Requests per IP per window | `1000` |
| `WALLET_RATE_LIMIT_MAX` | `POST /transact` requests per wallet per window | `120` |
| `RATE_LIMIT_WINDOW_MS` | Rate-limit window | `60000` |
| `OUTBOX_RELAY` | `api` runs the event relay in the API process; `worker` leaves it to `npm run worker` | `api` |
| `OUTBOX_SHARDS` / `OUTBOX_BATCH_SIZE` / `OUTBOX_INTERVAL_MS` | Relay partitions, batch size, poll interval | `1` / `100` / `500` |

Production build: `npm run build && npm start`. Optional separate relay: `npm run worker` (dev) or `npm run start:worker`.

### Frontend

```bash
cd frontend
cp .env.example .env     # VITE_API_URL=http://localhost:3000
npm install
npm run dev              # http://localhost:5173
```

The wallet id is saved in `localStorage` under `walletId`, so revisiting the page reopens the same wallet.

## 4. Database and query design

### 4.1 Why MySQL

Wallets need exact money, all-or-nothing writes and safe concurrent updates.

| Need | MySQL | MongoDB | Firestore |
| --- | --- | --- | --- |
| Exact money | Native `DECIMAL` | `Decimal128` or integer minor units | Integer storage by hand |
| Concurrent updates | Row-level `SELECT … FOR UPDATE` | Atomic updates / transactions | Transactions that retry under contention |
| All-or-nothing writes | ACID transactions by default | Multi-document transactions need a replica set | Supported, with limits |
| Integrity in the database | Foreign keys, `CHECK` constraints | Application-level only | Application-level only |
| Sort, page, export | SQL + composite indexes | Aggregation + indexes | Limited query flexibility |

### 4.2 Schema

**`wallets`**: `id` (PK), `public_id` (`UNIQUE`), `name` (`UNIQUE`), `balance DECIMAL(19,4)`, `created_at TIMESTAMP(3)`, `idempotency_key` (optional, `UNIQUE`). `CHECK (balance >= 0)`.

**`transactions`** (insert-only ledger): `id` (PK), `public_id` (`UNIQUE`), `wallet_id` (FK → `wallets.id`), signed `amount DECIMAL(19,4)`, `balance` after the transaction, `description`, `type` (`CREDIT`/`DEBIT`), `created_at TIMESTAMP(3)`, `idempotency_key` (optional, `UNIQUE (wallet_id, idempotency_key)`). There is no `CHECK (amount <> 0)` because a zero-balance setup still records a `Setup` row; `/transact` rejects zero in code.

**`outbox_events`**: events (`WalletCreated`, `TransactionCreated`) written in the same transaction as the money; see 5.3.

`created_at` has millisecond precision so same-second transactions still sort in real order.

**Public ids.** The API never returns the `AUTO_INCREMENT` keys. Every wallet and transaction also has a `public_id`: a random v4 UUID (`crypto.randomUUID()`) that the API returns as `id`, `walletId` and `transactionId`.

- There is no auth, so the wallet id is what gates access. Sequential ids (`/wallet/1`, `/wallet/2`, …) would let anyone walk every wallet; a v4 UUID has 122 random bits and cannot be guessed.
- Sequential ids also reveal volume (wallet `5231` means about 5,231 wallets).
- The internal `BIGINT` key stays the primary key, so foreign keys, index size and the `id` tie-break in sorting are unchanged. Repositories map between the two; services and controllers only see the public id.
- The API accepts ids in any letter case and returns them lowercase. A malformed id is `400`; a well-formed unknown one is `404`.
- On startup, databases created before this column existed get it added and filled with random UUIDs.

### 4.3 Queries and indexes

| Index | Serves |
| --- | --- |
| `(wallet_id, created_at, id)` | List by wallet, sorted by date |
| `(wallet_id, amount, id)` | List by wallet, sorted by amount |
| `UNIQUE (wallet_id, idempotency_key)` | Idempotent replay lookup |
| `UNIQUE (public_id)` on both tables | Lookup by the id the API returns |
| `UNIQUE (name)` on `wallets` | One wallet per username |

- Every list query ends with the internal `id` as a tie-break, so ordering is deterministic and offset pages never overlap. (The public UUIDs are random, so they are never used for ordering.)
- Sort column and direction come from a fixed whitelist; values are always bound parameters, so there is no SQL injection through sorting.
- `GET /transactions` runs the page query and the count in parallel.

### 4.4 Monetary precision

- Stored as `DECIMAL(19,4)`: exact, 4 decimal places.
- All arithmetic uses a `Money` value class around `decimal.js`, never JavaScript floats (`0.1 + 0.2` is exactly `0.3`).
- Input must match `^-?\d+(\.\d{1,4})?$`; `NaN`, `Infinity` and more than 4 decimals are rejected.
- The driver reads `DECIMAL` as strings (`decimalNumbers: false`), and writes use `toFixed(4)`.
- Responses use JSON numbers as the brief asks. JSON numbers are exact to 15 significant digits, so balances are capped at 10,000,000,000.0000 (11 + 4 digits) to guarantee the API never returns a rounded value.

### 4.5 Concurrency (race conditions)

`POST /transact/:walletId` runs in one database transaction:

1. `BEGIN`
2. `SELECT balance FROM wallets WHERE public_id = ? FOR UPDATE`: locks this wallet row
3. Replay if the `Idempotency-Key` was already used (see 4.6)
4. Compute the new balance with `Money`; 422 if negative or above the cap
5. `UPDATE wallets`, `INSERT INTO transactions`, `INSERT INTO outbox_events`
6. `COMMIT` (any error rolls back)

A second request on the same wallet waits for the lock, then reads the committed balance, so there are no lost updates and no overdrafts. Other wallets are not blocked. `CHECK (balance >= 0)` is a database backstop.

### 4.6 Idempotency

`POST /setup` and `POST /transact/:walletId` accept an optional `Idempotency-Key` header, so a client that times out can retry safely.

| Request | Result |
| --- | --- |
| New key | Runs normally |
| Same key, same body | Nothing new is written; returns the first response with `Idempotent-Replayed: true` |
| Same key, different body | 422 |
| No key | Runs normally |

For `/setup`, the username is unique as well, and the key decides what a taken username means:

| Setup request | Result |
| --- | --- |
| New username | Creates the wallet |
| Taken username, key of that wallet, same body | Replays the first response |
| Taken username, no key or another key | `409 Username is already taken` |

A username alone never replays. The response contains the wallet id, which is the only thing that gates access, so replaying by username would let anyone who guesses a name and balance take over that wallet. The key proves the caller sent the original request.

The key is stored on the row the request creates, in the same transaction as the money, behind a unique index. The key and the money therefore commit or roll back together, which a separate store like Redis cannot guarantee. Failed requests roll back and store nothing, so they can be retried with the same key. The UI generates a UUID per submission and reuses it on a network-error retry.

### 4.7 Rate limiting

Fixed-window limits, with counters in Redis when `REDIS_URL` is set (an atomic `INCR` + `PEXPIRE` script shared by all instances), otherwise in memory. If Redis is unreachable, each instance falls back to memory instead of failing requests.

| Limit | Key | Default | Headers |
| --- | --- | --- | --- |
| Every route except `/health` | Client IP | 1000 / min | `X-RateLimit-*` |
| `POST /transact/:walletId` | Wallet id | 120 / min | `X-Wallet-RateLimit-*` |

IPs change on reconnect and are shared behind NAT, so the per-IP limit is only a coarse flood guard; the per-wallet limit is stable across networks. With auth, production limits would key on the user or API key.

## 5. Design and scalability

### 5.1 Code structure and patterns

```text
backend/src/
  modules/wallet/        controller, service, repository, routes, types
  modules/transaction/   list and CSV export
  modules/events/        transactional outbox, relay, publishers (log / Redis Streams)
  common/                errors, middleware (validation, rate limit, idempotency), Money, utils
  config/                env, MySQL pool, schema startup, optional Redis client
  container.ts           wires pool → repositories → services → controllers
  app.ts                 Express setup
  server.ts              API entry point
  worker.ts              optional standalone outbox relay
frontend/src/
  api/  pages/  components/  hooks/  utils/
schema.sql
```

| Pattern | Where | Why |
| --- | --- | --- |
| Layered architecture | controller → service → repository | Controllers handle HTTP, services hold the rules, repositories hold SQL. Services never touch `req`/`res`, so a queue worker can call them unchanged. |
| Dependency injection | `container.ts` | Swap MySQL for a mock in tests, memory for Redis, or the event publisher, without touching callers. |
| Repository | `IWalletRepository`, `ITransactionRepository`, `IOutboxRepository` | Persistence behind interfaces. |
| Unit of Work | `runInTransaction(work)` | Every write in a request shares one connection and one commit. |
| Value Object | `Money` | Exact arithmetic in one place. |
| Strategy | `RateLimitStore`, `IEventPublisher` | Same caller, implementation chosen at startup. |
| Transactional outbox | `outbox_events` | Events exist only if the money change committed. |

### 5.2 Ordering guarantees

| Scope | Guarantee | How |
| --- | --- | --- |
| Writes on one wallet | Strictly serial | `SELECT … FOR UPDATE`; each transaction's `balance` equals the previous balance plus its amount |
| One wallet's ledger | Internal `id` order = commit order | The `AUTO_INCREMENT` id is assigned while the wallet lock is held |
| Date sort | Real time, then internal `id` | `TIMESTAMP(3)` plus `id` tie-break |
| Different wallets | Independent, parallel | Row-level locks |
| One wallet's events | Published in commit order | Outbox read in its `id` order; one relay per shard (MySQL `GET_LOCK`); streams partitioned by wallet |
| Client send order | Not guaranteed by any server | The UI waits for each response; retries are safe via `Idempotency-Key` |

### 5.3 Queues: transactional outbox

`POST /transact` stays synchronous, returning the new balance as the brief requires. Side effects (notifications, webhooks, analytics) go through the outbox:

```text
POST /transact ─► one MySQL transaction:
                    lock wallet → update balance → insert transaction
                    → insert outbox_events (TransactionCreated)     ← same commit
               ◄─ 200 { balance, transactionId }

Relay (in the API, or `npm run worker`), every 500 ms:
  GET_LOCK(shard) → read pending events in id order → publish → mark published
  publisher: Redis Streams `wallet-events:<partition>` if REDIS_URL is set, else console log
```

- Delivery is at-least-once; consumers dedupe on the event `id`. Failed batches stay pending and retry in order.
- Scale by raising `OUTBOX_SHARDS` or running more workers; each shard has one publisher at a time, which keeps per-wallet order.
- Published rows older than 7 days are purged hourly.
- To use BullMQ, SQS FIFO (`MessageGroupId = walletId`) or Kafka (key = `walletId`), implement `IEventPublisher` and register it in `container.ts`.
- Locally, each transaction prints an `[event] … TransactionCreated` line in the API log. With Redis, `npm run events:tail` reads the streams.

Making `/transact` itself asynchronous (`202 Accepted`) would break the required `200 { balance, transactionId }` contract; because services are transport-agnostic, it would change only one controller method.

## 6. Testing

**Concurrency test:** 20 parallel debits of 1 on a wallet with balance 10.

```bash
cd backend
npm run test:concurrency                       # or API_URL=$API npm run test:concurrency
```

Expected output: `success count: 10`, `422 count: 10`, `final balance: 0`.

**Full API suite** (`wallet-tests.mjs`, no dependencies): 41 API cases (validation, precision, pagination, sorting, CSV, error codes) plus 4 concurrency cases (parallel debits, lost updates, isolation between wallets).

```bash
BASE=$API node wallet-tests.mjs                # prints results and writes test-report.md
```

---

Authentication is out of scope, as the brief asks. A production deployment would add authentication and wallet-level authorization.
