const base = (process.env.API_URL || 'http://localhost:3000').replace(/\/$/, '');

type Json = Record<string, unknown>;

/** Parses a response body as JSON, or an empty object when the body is empty. */
async function readJson(res: Response): Promise<Json> {
  const text = await res.text();
  if (!text) return {};
  return JSON.parse(text) as Json;
}

/** Creates a wallet with 10 and fires 20 parallel debits of 1. */
async function main(): Promise<void> {
  const setupRes = await fetch(`${base}/setup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // Usernames are unique, so each run needs its own.
    body: JSON.stringify({ name: `concurrency ${Date.now().toString(36)}`, balance: 10 }),
  });
  const setup = await readJson(setupRes);
  if (!setupRes.ok || typeof setup.id !== 'string') {
    console.error('setup failed', setupRes.status, setup);
    process.exit(1);
  }

  const results = await Promise.all(
    Array.from({ length: 20 }, () =>
      fetch(`${base}/transact/${setup.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: -1, description: 'concurrent debit' }),
      }).then(async (res) => ({ status: res.status, body: await readJson(res) })),
    ),
  );

  const success = results.filter((result) => result.status === 200).length;
  const insufficient = results.filter((result) => result.status === 422).length;
  const other = results.filter((result) => result.status !== 200 && result.status !== 422);

  const walletRes = await fetch(`${base}/wallet/${setup.id}`);
  const wallet = await readJson(walletRes);
  const finalBalance = wallet.balance;

  console.log(`success count: ${success}`);
  console.log(`422 count: ${insufficient}`);
  console.log(`final balance: ${String(finalBalance)}`);
  console.log('expected: 10 / 10 / 0');
  if (other.length > 0) {
    console.log('other statuses:', other.map((result) => result.status).join(', '));
  }

  if (success !== 10 || insufficient !== 10 || Number(finalBalance) !== 0) {
    process.exit(1);
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
