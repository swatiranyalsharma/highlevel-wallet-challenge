# Wallet

This is a HighLevel full-stack hiring assignment. A Node.js API stores money in MySQL, and a React app creates a wallet, records credits and debits, and lists transactions.

Money is stored as `DECIMAL(19,4)`. Amounts are checked in Node with a `Money` class around `decimal.js` before they are written. Concurrent spends on the same wallet are serialized with `SELECT ... FOR UPDATE`.

## Hosted

There is no login on either service.

| | URL |
| --- | --- |
| UI | https://web-production-c1a55ddc.up.railway.app |
| API | https://api-production-23d4c775.up.railway.app |
| Swagger | https://api-production-23d4c775.up.railway.app/docs/ |

The API creates the tables from `schema.sql` on startup. Railway project: `highlevel-wallet` (services `MySQL`, `api`, `web`).

## Code layout

```
backend/src/
  modules/wallet/         controller, service, repository, routes, types
  modules/transaction/    list and CSV export
  common/errors/          HttpError, ValidationError, NotFoundError, InsufficientBalanceError, BalanceLimitError
  common/middleware/      error handler, no-store, rate limiter, Idempotency-Key, request checks that run before controllers
  common/utils/           date, CSV, input and Idempotency-Key parsing helpers
  common/money/           Money value class
  config/                 env, MySQL pool, schema startup, optional Redis client
  container.ts            wires pool → repository → service → controller
  app.ts                  Express setup
  server.ts               listens on PORT
frontend/src/
  api/                    walletApi.ts, transactionApi.ts
  pages/                  WalletPage, TransactionsPage
  components/             SetupForm, TransactForm, TxnTable
  hooks/                  useWallet, useTransactions
  utils/                  formatMoney, formatDate, Idempotency-Key generation
```

`src/types.ts` holds the repository interfaces and the DTO types. The MySQL pool is the only module-level singleton. Everything else is constructed in `createContainer()`.

## Setup

Requirements: Node.js 22+, MySQL 8.

Create the database and tables:

```bash
mysql -u root -p < schema.sql
```

`schema.sql` creates the `wallet` database and the `wallets` and `transactions` tables. You can skip this step: the API applies `schema.sql` on startup. It also adds the `idempotency_key` columns to an existing database that does not have them yet.

### Backend

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

The API listens on port **3000**.

| Variable | Meaning | Example |
| --- | --- | --- |
| `PORT` | HTTP port | `3000` |
| `DB_HOST` | MySQL host | `127.0.0.1` |
| `DB_PORT` | MySQL port | `3306` |
| `DB_USER` | MySQL user | `root` |
| `DB_PASSWORD` | MySQL password | |
| `DB_NAME` | Database name | `wallet` |
| `DB_SSL` | `true` only for a public MySQL host that needs TLS | |
| `REDIS_URL` | Optional. Shares rate-limit counters across API instances. Unset = in-memory counters | |
| `RATE_LIMIT_MAX` | Requests allowed per IP per window | `1000` |
| `RATE_LIMIT_WINDOW_MS` | Rate-limit window in milliseconds | `60000` |

### Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

The UI listens on port **5173**. `VITE_API_URL` is the API origin, default `http://localhost:3000`.

Open http://localhost:5173. The wallet id is stored in `localStorage` under `walletId`.

### Production-style API start

```bash
cd backend
npm run build
npm start
```

## Commands to run both

Terminal 1:

```bash
cd backend && npm run dev
```

Terminal 2:

```bash
cd frontend && npm run dev
```

## API

Interactive docs for every endpoint are at http://localhost:3000/docs while the API is running.

Errors are JSON: `{ "error": "message" }`.

| Status | When |
| --- | --- |
| 400 | Invalid body or query (bad amount, missing name, zero transaction amount) |
| 404 | Wallet does not exist |
| 422 | Debit would make the balance negative (`Insufficient balance`), a credit would take it above 10,000,000,000.0000 (`Balance limit exceeded`), or an `Idempotency-Key` was reused with a different body |
| 429 | Rate limit exceeded. `Retry-After` says how many seconds to wait |
| 500 | Unexpected failure |

Ids are strings. `amount` and `balance` are JSON numbers. `date` is an ISO-8601 string.

### `POST /setup`

Body: `{ "balance"?: number | string, "name": string }`

`name` is required, trimmed, 1–100 characters. `balance` is optional and defaults to `0`. It must be `>= 0` and have at most 4 decimal places.

Optional header: `Idempotency-Key`. See [Idempotency](#idempotency).

The wallet row and the opening transaction are inserted in one database transaction. The transaction amount equals the opening balance, `balance` is that same value, `description` is `Setup`, and `type` is `CREDIT`.

```bash
curl -s -X POST http://localhost:3000/setup \
  -H 'Content-Type: application/json' \
  -d '{"name":"Ada","balance":"25.5000"}'
```

```json
{
  "id": "1",
  "balance": 25.5,
  "transactionId": "1",
  "name": "Ada",
  "date": "2026-11-27T18:30:00.000Z"
}
```

### `POST /transact/:walletId`

Body: `{ "amount": number | string, "description": string }`

A positive amount is a credit. A negative amount is a debit. Zero is rejected. At most 4 decimal places. `description` is required, trimmed, 1–255 characters.

Optional header: `Idempotency-Key`. See [Idempotency](#idempotency).

```bash
curl -s -X POST http://localhost:3000/transact/1 \
  -H 'Content-Type: application/json' \
  -d '{"amount":"-1.2500","description":"Coffee"}'
```

```json
{ "balance": 24.25, "transactionId": "2" }
```

### `GET /transactions`

Query: `walletId` (required), `skip` (default `0`), `limit` (default `10`, capped at `100`), `sortBy` (`date` or `amount`, default `date`), `order` (`ASC` or `DESC`, default `DESC`).

`sortBy=date` orders by `created_at`. Ties are broken by `id` in the same direction as `order`, so the `(wallet_id, column, id)` index is read in order without an extra sort. Sort column and direction come from a fixed whitelist and are never taken raw from the query string.

The response is an array. The `X-Total-Count` header is the number of transactions for that wallet. CORS exposes that header so the UI can paginate.

Each row's transaction id is returned as `id`. The assignment's field list names it `_id`, but its response format and worked example both use `id`, so the API follows those and uses `id` on every endpoint.

```bash
curl -s -D - 'http://localhost:3000/transactions?walletId=1&skip=0&limit=10&sortBy=date&order=DESC'
```

```json
[
  {
    "id": "2",
    "walletId": "1",
    "amount": -1.25,
    "balance": 24.25,
    "description": "Coffee",
    "date": "2026-11-27T18:31:00.000Z",
    "type": "DEBIT"
  }
]
```

### `GET /wallet/:id`

```bash
curl -s http://localhost:3000/wallet/1
```

```json
{ "id": "1", "balance": 24.25, "name": "Ada", "date": "2026-11-27T18:30:00.000Z" }
```

### `GET /transactions/export?walletId=`

Streams a CSV file. Columns: `Date`, `Description`, `Type`, `Amount`, `Balance`.

```bash
curl -s -OJ 'http://localhost:3000/transactions/export?walletId=1'
```

## Schema

`wallets` holds one row per wallet: `id`, `name`, `balance DECIMAL(19,4)`, `created_at`, and an optional `idempotency_key` (`UNIQUE`). A `CHECK` constraint rejects a negative balance.

`transactions` is insert-only history: `wallet_id`, signed `amount`, running `balance`, `description`, `type` (`CREDIT` or `DEBIT`), `created_at`, and an optional `idempotency_key` (`UNIQUE (wallet_id, idempotency_key)`). `wallet_id` references `wallets(id)`. Indexes on `(wallet_id, created_at, id)` and `(wallet_id, amount, id)` match the list sorts.

There is no `CHECK (amount <> 0)`. A setup with balance `0` still needs a `Setup` row. `/transact` rejects zero in application code.

## Idempotency

A client that times out cannot tell whether its request reached the server. Retrying could charge the wallet twice. `POST /setup` and `POST /transact/:walletId` accept an optional `Idempotency-Key` header so a retry is safe:

```bash
curl -s -X POST http://localhost:3000/transact/1 \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: 3f1c2a9e-7b4d-4c8e-9a21-5d6e7f8a9b01' \
  -d '{"amount":"-1.2500","description":"Coffee"}'
```

| Request | Result |
| --- | --- |
| New key | Runs normally |
| Same key, same body | Nothing new is written. Returns the first response with header `Idempotent-Replayed: true` |
| Same key, different body | 422 |
| No key | Runs normally; retries are not deduplicated |

The UI generates a UUID per submission and reuses it if the request fails with a network error.

### How it works

The key is stored on the row the request creates, behind a `UNIQUE` constraint.

| Endpoint | Column | Constraint |
| --- | --- | --- |
| `POST /setup` | `wallets.idempotency_key` | `UNIQUE (idempotency_key)` |
| `POST /transact/:walletId` | `transactions.idempotency_key` | `UNIQUE (wallet_id, idempotency_key)` |

`POST /transact/:walletId`, inside the same database transaction as the money movement:

1. `SELECT ... FOR UPDATE` locks the wallet row. Requests for one wallet now run one at a time, so a retry waits for the first request to finish.
2. Look up a transaction for this wallet with this key.
3. If one exists, compare its `amount` and `description` with the request. Different → 422. Same → return its `id` and its stored `balance`, which is the balance after that transaction, so the replay matches the first response.
4. Otherwise apply the transaction and insert the row with the key. The unique index is a backstop: a duplicate can never commit.

`POST /setup` has no existing row to lock, so the unique index does the work. The `INSERT INTO wallets` carries the key. A concurrent request with the same key waits on the index until the first one commits; it then gets a duplicate-key error, reads the existing wallet and its Setup row, and replays them (or returns 422 if `name` or `balance` differ). If the first one rolls back, the second insert simply succeeds.

The key and the money are written in one transaction, so they commit or roll back together. A crash can never leave money moved without its key, or a key saved without its money.

A failed request (for example 422 `Insufficient balance`) rolls back and stores nothing. Retrying it with the same key runs it again. Only successful responses are replayed.

## Rate limiting

Every route except `/health` is limited per client IP: `RATE_LIMIT_MAX` requests per `RATE_LIMIT_WINDOW_MS` (default 1000 per minute). Each response carries `X-RateLimit-Limit` and `X-RateLimit-Remaining`. Over the limit, the API returns 429 with `Retry-After`.

Counters live in memory by default, which is correct for one instance. With `REDIS_URL` set, all instances share one counter in Redis (an atomic `INCR` + `PEXPIRE` script). If Redis is unreachable, each instance falls back to its own in-memory counter instead of failing requests.

## Why MySQL

| Need | MySQL | MongoDB | Firebase (Firestore) |
| --- | --- | --- | --- |
| Exact money | `DECIMAL(19,4)` is exact | Needs `Decimal128` or integer minor units, plus conversion code | Numbers are floating point; you would store integers yourself |
| No lost updates | `SELECT ... FOR UPDATE` locks the wallet row | Possible with `$inc` and a balance filter, but easy to get wrong | Transactions exist, but they retry under contention |
| All-or-nothing writes | `BEGIN` / `COMMIT` is the default | Multi-document transactions need a replica set | Supported, with different limits |
| Rules in the database | Foreign keys and `CHECK (balance >= 0)` | No foreign keys; validation is weaker | No constraints; rules live only in code |
| Sort, page, export | SQL plus an index | `skip` / `limit` works | Offset pagination and sorting are awkward |

## Precision

- The API accepts a number or a numeric string matching `^-?\d+(\.\d{1,4})?$`.
- `NaN`, `Infinity`, more than 4 decimal places, and absolute values above `1,000,000,000` are rejected.
- All addition uses the `Money` class (`common/money`), which wraps `decimal.js`. Values are stored with `toFixed(4)`, so the driver writes a 4-decimal decimal string.
- The mysql2 pool sets `decimalNumbers: false`, so `DECIMAL` columns come back as strings and are not turned into JavaScript floats before `decimal.js` sees them.
- JSON responses still use numbers for `amount` and `balance`, as the API contract asks. The UI prints 4 decimal places.

## Concurrency

`POST /transact/:walletId` does this inside one connection:

1. `BEGIN`
2. `SELECT balance FROM wallets WHERE id = ? FOR UPDATE`
3. Return 404 if the wallet is missing
4. Add the amount with `Money.add`
5. Return 422 `Insufficient balance` if the result is negative
6. Return 422 `Balance limit exceeded` if a credit takes the result above 10,000,000,000.0000
7. `UPDATE` the wallet and `INSERT` the transaction
8. `COMMIT`

The balance cap keeps every balance exact in JSON: a JSON number holds 15 significant digits, and 10,000,000,000.0000 uses all 15 (11 before the point, 4 after). It also keeps the value far below the `DECIMAL(19,4)` column maximum. If MySQL still reports an out-of-range value, the API answers 422 rather than 500. Debits are never blocked by the cap.

`FOR UPDATE` locks that wallet row until commit or rollback. A second debit on the same wallet waits, then reads the balance the first request committed. The connection is always released, and any error rolls the transaction back.

The `CHECK (balance >= 0)` constraint is a backstop if a write ever skips the application check.

### Concurrency test

Start the API, then in `backend`:

```bash
npm run test:concurrency
```

The script creates a wallet with balance `10` and fires 20 parallel debits of `-1`. It prints the success count, the 422 count, and the final balance. The expected line is `10 / 10 / 0`.

Optional: `API_URL=http://localhost:3000 npm run test:concurrency`.
