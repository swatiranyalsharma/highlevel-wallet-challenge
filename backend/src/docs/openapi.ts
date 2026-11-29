const errorSchema = {
  type: 'object',
  required: ['error'],
  properties: {
    error: { type: 'string' },
  },
} as const;

const money = {
  oneOf: [
    { type: 'number' },
    { type: 'string', pattern: '^-?\\d+(\\.\\d{1,4})?$' },
  ],
  example: '10.5000',
} as const;

const walletId = {
  type: 'string',
  format: 'uuid',
  pattern: '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$',
  // No example on purpose: Swagger UI would prefill it, and a made-up id only ever returns 404.
  description: 'Public wallet id (random UUID). Paste the id returned by POST /setup.',
} as const;

const tooManyRequests = {
  description: 'Rate limit exceeded. Wait Retry-After seconds.',
  headers: {
    'Retry-After': { schema: { type: 'integer' }, description: 'Seconds until the limit resets.' },
  },
  content: { 'application/json': { schema: errorSchema } },
} as const;

const rateLimitHeaders = {
  'X-RateLimit-Limit': { schema: { type: 'integer' }, description: 'Requests allowed per IP per window.' },
  'X-RateLimit-Remaining': { schema: { type: 'integer' }, description: 'Requests left in this window.' },
} as const;

const replayedHeader = {
  'Idempotent-Replayed': {
    schema: { type: 'string', enum: ['true'] },
    description: 'Present only when this response is a replay of an earlier request with the same Idempotency-Key.',
  },
} as const;

const dateRange = [
  { name: 'from', in: 'query', required: false, schema: { type: 'string', format: 'date-time' }, description: 'Optional. Only transactions at or after this instant (ISO 8601, e.g. 2026-11-01T00:00:00Z).' },
  { name: 'to', in: 'query', required: false, schema: { type: 'string', format: 'date-time' }, description: 'Optional. Only transactions at or before this instant. Must not be before from.' },
] as const;

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Wallet API',
    version: '1.0.0',
    description: 'Setup a wallet, record credits and debits, and list or export transactions. Amounts use at most 4 decimal places.',
  },
  servers: [{ url: '/' }],
  tags: [
    { name: 'Wallet' },
    { name: 'Transactions' },
  ],
  paths: {
    '/setup': {
      post: {
        tags: ['Wallet'],
        summary: 'Create a wallet',
        description: 'Inserts the wallet and a Setup credit in one database transaction. An omitted balance defaults to 0. The name is a username and must be unique, ignoring case and accents.',
        parameters: [{ name: 'Idempotency-Key', in: 'header', required: false, schema: { type: 'string', maxLength: 100, example: '3f1c2a9e-7b4d-4c8e-9a21-5d6e7f8a9b01' }, description: 'Optional. Retrying with the same key and body returns the first response (header Idempotent-Replayed: true) instead of creating a second transaction. Reusing a key with a different body returns 422. Keys are stored on the created wallet or transaction row and never expire.' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string', minLength: 1, maxLength: 100, example: 'change-me-to-a-new-username', description: 'Username. Must be unique (ignoring case and accents), so change it before each Try it out.' },
                  balance: { ...money, description: 'Optional. Must be >= 0. Defaults to 0.' },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Wallet created, or the first response replayed for a repeated Idempotency-Key',
            headers: { ...replayedHeader, ...rateLimitHeaders },
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/SetupResponse' },
              },
            },
          },
          '400': { description: 'Invalid name or balance', content: { 'application/json': { schema: errorSchema } } },
          '409': { description: 'Username already taken (and the Idempotency-Key, if any, does not belong to that wallet)', content: { 'application/json': { schema: errorSchema } } },
          '422': { description: 'Idempotency-Key reused with a different name or balance', content: { 'application/json': { schema: errorSchema } } },
          '429': tooManyRequests,
        },
      },
    },
    '/transact/{walletId}': {
      post: {
        tags: ['Wallet'],
        summary: 'Credit or debit a wallet',
        description: 'A positive amount is a credit. A negative amount is a debit. Zero is rejected. The wallet row is locked for the update.',
        parameters: [{ name: 'walletId', in: 'path', required: true, schema: walletId }, { name: 'Idempotency-Key', in: 'header', required: false, schema: { type: 'string', maxLength: 100, example: '3f1c2a9e-7b4d-4c8e-9a21-5d6e7f8a9b01' }, description: 'Optional. Retrying with the same key and body returns the first response (header Idempotent-Replayed: true) instead of creating a second transaction. Reusing a key with a different body returns 422. Keys are stored on the created wallet or transaction row and never expire.' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['amount', 'description'],
                properties: {
                  amount: { ...money, description: 'Positive credits, negative debits. Must not be 0.' },
                  description: { type: 'string', minLength: 1, maxLength: 255, example: 'Coffee' },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Transaction recorded, or the first response replayed for a repeated Idempotency-Key',
            headers: {
              ...replayedHeader,
              'X-Wallet-RateLimit-Limit': { schema: { type: 'integer' }, description: 'Requests allowed per wallet per window.' },
              'X-Wallet-RateLimit-Remaining': { schema: { type: 'integer' }, description: 'Requests left for this wallet in this window.' },
            },
            content: { 'application/json': { schema: { $ref: '#/components/schemas/TransactResponse' } } },
          },
          '400': { description: 'Invalid wallet id, amount, or description', content: { 'application/json': { schema: errorSchema } } },
          '404': { description: 'Wallet not found', content: { 'application/json': { schema: errorSchema } } },
          '422': {
            description: 'Insufficient balance, a credit above the 10000000000.0000 cap (Balance limit exceeded), or an Idempotency-Key reused with a different body',
            content: { 'application/json': { schema: errorSchema } },
          },
          '429': { ...tooManyRequests, description: 'Rate limit exceeded, per IP or per wallet. Wait Retry-After seconds.' },
        },
      },
    },
    '/wallet/{id}': {
      get: {
        tags: ['Wallet'],
        summary: 'Get wallet details',
        parameters: [{ name: 'id', in: 'path', required: true, schema: walletId }],
        responses: {
          '200': {
            description: 'Wallet',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Wallet' } } },
          },
          '400': { description: 'Invalid wallet id', content: { 'application/json': { schema: errorSchema } } },
          '404': { description: 'Wallet not found', content: { 'application/json': { schema: errorSchema } } },
          '429': tooManyRequests,
        },
      },
    },
    '/transactions': {
      get: {
        tags: ['Transactions'],
        summary: 'List transactions',
        description: 'Returns one page. X-Total-Count is the full count for the wallet. sortBy=date orders by created_at. Ties are broken by id in the same direction as order.',
        parameters: [
          { name: 'walletId', in: 'query', required: true, schema: walletId },
          { name: 'skip', in: 'query', schema: { type: 'integer', minimum: 0, default: 0 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 } },
          { name: 'sortBy', in: 'query', schema: { type: 'string', enum: ['date', 'amount'], default: 'date' } },
          { name: 'order', in: 'query', schema: { type: 'string', enum: ['ASC', 'DESC'], default: 'DESC' } },
          ...dateRange,
        ],
        responses: {
          '200': {
            description: 'Transaction page',
            headers: {
              'X-Total-Count': { schema: { type: 'integer' }, description: 'Total transactions for this wallet (inside from/to when given).' },
            },
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/Transaction' } },
              },
            },
          },
          '400': { description: 'Invalid query', content: { 'application/json': { schema: errorSchema } } },
          '404': { description: 'Wallet not found', content: { 'application/json': { schema: errorSchema } } },
          '429': tooManyRequests,
        },
      },
    },
    '/transactions/export': {
      get: {
        tags: ['Transactions'],
        summary: 'Export transactions as CSV',
        description: 'Streams every transaction, oldest first, optionally inside from/to. Columns are Date, Description, Type, Amount, and Balance.',
        parameters: [{ name: 'walletId', in: 'query', required: true, schema: walletId }, ...dateRange],
        responses: {
          '200': {
            description: 'CSV file',
            content: { 'text/csv': { schema: { type: 'string', example: 'Date,Description,Type,Amount,Balance\n' } } },
          },
          '400': { description: 'Invalid wallet id or date range', content: { 'application/json': { schema: errorSchema } } },
          '404': { description: 'Wallet not found', content: { 'application/json': { schema: errorSchema } } },
          '429': tooManyRequests,
        },
      },
    },
  },
  components: {
    schemas: {
      Wallet: {
        type: 'object',
        required: ['id', 'balance', 'name', 'date'],
        properties: {
          id: { type: 'string', format: 'uuid', example: '7c9e6679-7425-40de-944b-e07fc1f90ae7' },
          balance: { type: 'number', example: 10.5 },
          name: { type: 'string', example: 'Ada' },
          date: { type: 'string', format: 'date-time' },
        },
      },
      SetupResponse: {
        allOf: [
          { $ref: '#/components/schemas/Wallet' },
          {
            type: 'object',
            required: ['transactionId'],
            properties: { transactionId: { type: 'string', format: 'uuid', example: '5b2f8d3a-91c4-4e6b-8a0f-2d7e1c4b9a63' } },
          },
        ],
      },
      TransactResponse: {
        type: 'object',
        required: ['balance', 'transactionId'],
        properties: {
          balance: { type: 'number', example: 9.25 },
          transactionId: { type: 'string', format: 'uuid', example: 'e1a4c7f0-3b8d-4f2a-9c65-8d0b7e3f1a24' },
        },
      },
      Transaction: {
        type: 'object',
        required: ['id', 'walletId', 'amount', 'balance', 'description', 'date', 'type'],
        properties: {
          id: { type: 'string', format: 'uuid', example: 'e1a4c7f0-3b8d-4f2a-9c65-8d0b7e3f1a24' },
          walletId: { type: 'string', format: 'uuid', example: '7c9e6679-7425-40de-944b-e07fc1f90ae7' },
          amount: { type: 'number', example: -1.25 },
          balance: { type: 'number', example: 9.25 },
          description: { type: 'string' },
          date: { type: 'string', format: 'date-time' },
          type: { type: 'string', enum: ['CREDIT', 'DEBIT'] },
        },
      },
    },
  },
};
