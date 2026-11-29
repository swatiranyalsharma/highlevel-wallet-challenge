// HighLevel Wallet – API + concurrency test suite (Node 18+, zero dependencies)
// Usage:  BASE=https://web-production-c1a55ddc.up.railway.app node wallet-tests.mjs
// Writes test-report.md next to this file and prints a summary.

import { writeFileSync } from 'node:fs';

const BASE = (process.env.BASE || 'https://web-production-c1a55ddc.up.railway.app').replace(/\/$/, '');
const results = [];
let rateLimited = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Usernames are unique, so every run tags its wallets to avoid colliding with earlier runs.
const RUN = Date.now().toString(36);
const uname = (name) => `${name} ${RUN}`;

async function req(method, path, body, { retry429 = true, headers = {} } = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const started = Date.now();
    const res = await fetch(BASE + path, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    if (res.status === 429) {
      rateLimited++;
      if (retry429 && attempt === 0) {
        const wait = (Number(res.headers.get('retry-after')) || 60) * 1000;
        console.log(`  rate limited, waiting ${wait / 1000}s…`);
        await sleep(wait);
        continue;
      }
    }
    let json;
    try { json = JSON.parse(text); } catch { json = undefined; }
    return { status: res.status, json, text, headers: res.headers, ms: Date.now() - started };
  }
}

async function test(id, area, name, expected, fn) {
  try {
    const { pass, actual } = await fn();
    results.push({ id, area, name, expected, actual, pass });
    console.log(`${pass ? 'PASS' : 'FAIL'}  ${id}  ${name}${pass ? '' : `  → ${actual}`}`);
  } catch (e) {
    results.push({ id, area, name, expected, actual: `Error: ${e.message}`, pass: false });
    console.log(`FAIL  ${id}  ${name}  → Error: ${e.message}`);
  }
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isStr = (v) => typeof v === 'string' && v.length > 0;
const short = (r) => `${r.status} ${(r.text || '').slice(0, 160).replace(/\s+/g, ' ')}`;
const closeToNow = (d, mins = 3) => Math.abs(new Date(d).getTime() - Date.now()) < mins * 60_000;

async function setup(balance, name = 'Test Wallet') {
  const body = { name: uname(name), ...(balance === undefined ? {} : { balance }) };
  const r = await req('POST', '/setup', body);
  return r.json;
}

async function main() {
  console.log(`Testing ${BASE}\n`);

  // Sanity: is this the API or the frontend?
  const probe = await req('GET', '/wallet/1');
  if ((probe.headers.get('content-type') || '').includes('text/html')) {
    console.log('WARNING: this URL returns HTML for /wallet/1. It may be the frontend, not the API.');
    console.log('Re-run with BASE set to the backend URL.\n');
  }

  // ---------- /setup ----------
  let w;
  await test('API-01', 'Setup', 'Create wallet with 4-decimal balance (20.5612)', '200, balance 20.5612, all fields', async () => {
    const r = await req('POST', '/setup', { balance: 20.5612, name: uname('Hello world') });
    w = r.json;
    const ok = r.status === 200 && r.json && isStr(String(r.json.id)) && r.json.balance === 20.5612
      && r.json.name === uname('Hello world') && r.json.transactionId !== undefined && r.json.date;
    return { pass: ok, actual: short(r) };
  });

  await test('API-02', 'Setup', 'Field names exactly { id, balance, transactionId, name, date }', 'exact keys', async () => {
    const keys = Object.keys(w || {}).sort().join(',');
    return { pass: keys === 'balance,date,id,name,transactionId', actual: keys };
  });

  await test('API-03', 'Setup', 'ids returned as strings (spec examples use strings)', 'id and transactionId are strings', async () => {
    return { pass: typeof w?.id === 'string' && typeof w?.transactionId === 'string', actual: `id:${typeof w?.id} transactionId:${typeof w?.transactionId}` };
  });

  await test('API-04', 'Setup', 'Setup date is current time (timezone check)', 'date within 3 min of now', async () => {
    return { pass: !!w?.date && closeToNow(w.date), actual: `date=${w?.date}, now=${new Date().toISOString()}` };
  });

  await test('API-05', 'Setup', 'Balance omitted defaults to 0', '200, balance 0', async () => {
    const r = await req('POST', '/setup', { name: uname('No balance') });
    return { pass: r.status === 200 && r.json?.balance === 0, actual: short(r) };
  });

  await test('API-06', 'Setup', 'Missing name rejected', '400', async () => {
    const r = await req('POST', '/setup', { balance: 10 });
    return { pass: r.status === 400, actual: short(r) };
  });

  await test('API-07', 'Setup', 'Whitespace-only name rejected', '400', async () => {
    const r = await req('POST', '/setup', { balance: 10, name: '   ' });
    return { pass: r.status === 400, actual: short(r) };
  });

  await test('API-08', 'Setup', 'Negative balance rejected', '400', async () => {
    const r = await req('POST', '/setup', { balance: -5, name: 'Neg' });
    return { pass: r.status === 400, actual: short(r) };
  });

  await test('API-09', 'Setup', 'More than 4 decimals rejected (1.12345)', '400', async () => {
    const r = await req('POST', '/setup', { balance: 1.12345, name: 'Too precise' });
    return { pass: r.status === 400, actual: short(r) };
  });

  await test('API-10', 'Setup', 'Non-numeric balance rejected ("abc")', '400', async () => {
    const r = await req('POST', '/setup', { balance: 'abc', name: 'Bad' });
    return { pass: r.status === 400, actual: short(r) };
  });

  await test('API-11', 'Setup', 'Malformed JSON body handled', '400, not 500', async () => {
    const res = await fetch(BASE + '/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad json' });
    return { pass: res.status === 400, actual: `${res.status}` };
  });

  await test('API-42', 'Setup', 'Taken username rejected', '409', async () => {
    const r = await req('POST', '/setup', { balance: 20.5612, name: uname('Hello world') });
    return { pass: r.status === 409, actual: short(r) };
  });

  await test('API-43', 'Setup', 'Username check ignores case', '409 for upper-case copy', async () => {
    const r = await req('POST', '/setup', { name: uname('No balance').toUpperCase() });
    return { pass: r.status === 409, actual: short(r) };
  });

  const setupKey = `setup-${RUN}`;
  const keyed = await req('POST', '/setup', { balance: 7, name: uname('Keyed') }, { headers: { 'Idempotency-Key': setupKey } });
  await test('API-44', 'Setup', 'Retry with same username, key and body replays', '200, same id, Idempotent-Replayed: true', async () => {
    const r = await req('POST', '/setup', { balance: 7, name: uname('Keyed') }, { headers: { 'Idempotency-Key': setupKey } });
    const ok = keyed.status === 200 && r.status === 200 && r.json?.id === keyed.json?.id
      && r.headers.get('idempotent-replayed') === 'true';
    return { pass: ok, actual: `first=${keyed.status} retry=${short(r)} replayed=${r.headers.get('idempotent-replayed')}` };
  });

  await test('API-45', 'Setup', 'Same username with another key does not reveal the wallet', '409, no id', async () => {
    const r = await req('POST', '/setup', { balance: 7, name: uname('Keyed') }, { headers: { 'Idempotency-Key': `other-${RUN}` } });
    return { pass: r.status === 409 && r.json?.id === undefined, actual: short(r) };
  });

  await test('API-46', 'Setup', 'Same key with a different balance rejected', '422', async () => {
    const r = await req('POST', '/setup', { balance: 8, name: uname('Keyed') }, { headers: { 'Idempotency-Key': setupKey } });
    return { pass: r.status === 422, actual: short(r) };
  });

  // ---------- /transact ----------
  const t = await setup(10, 'Wallet A');
  const tid = t?.id;

  await test('API-12', 'Transact', 'Credit 2.4 → balance 12.4 (spec example)', '200 { balance: 12.4, transactionId }', async () => {
    const r = await req('POST', `/transact/${tid}`, { amount: 2.4, description: 'Recharge' });
    const keys = Object.keys(r.json || {}).sort().join(',');
    return { pass: r.status === 200 && r.json?.balance === 12.4 && keys === 'balance,transactionId', actual: `${short(r)} keys=${keys}` };
  });

  await test('API-13', 'Transact', 'Debit -2.4 → balance 10', '200, balance 10', async () => {
    const r = await req('POST', `/transact/${tid}`, { amount: -2.4, description: 'Coffee' });
    return { pass: r.status === 200 && r.json?.balance === 10, actual: short(r) };
  });

  await test('API-14', 'Transact', 'Floating point: 0.1 + 0.2 credits give exactly +0.3', 'balance 10.3', async () => {
    await req('POST', `/transact/${tid}`, { amount: 0.1, description: 'a' });
    const r = await req('POST', `/transact/${tid}`, { amount: 0.2, description: 'b' });
    return { pass: r.json?.balance === 10.3, actual: short(r) };
  });

  await test('API-15', 'Transact', 'Precision: 4.1203 + 0.321 + 1.0045 (spec values)', 'balance 15.7458', async () => {
    await req('POST', `/transact/${tid}`, { amount: 4.1203, description: 'p1' });
    await req('POST', `/transact/${tid}`, { amount: 0.321, description: 'p2' });
    const r = await req('POST', `/transact/${tid}`, { amount: 1.0045, description: 'p3' });
    return { pass: r.json?.balance === 15.7458, actual: short(r) };
  });

  await test('API-16', 'Transact', 'Insufficient balance rejected', '422, balance unchanged', async () => {
    const r = await req('POST', `/transact/${tid}`, { amount: -1000, description: 'Too much' });
    const after = await req('GET', `/wallet/${tid}`);
    return { pass: r.status === 422 && after.json?.balance === 15.7458, actual: `${short(r)} | balance after=${after.json?.balance}` };
  });

  await test('API-17', 'Transact', 'Debit exactly to zero allowed', '200, balance 0', async () => {
    const w2 = await setup(5.5, 'Exact');
    const r = await req('POST', `/transact/${w2.id}`, { amount: -5.5, description: 'All' });
    return { pass: r.status === 200 && r.json?.balance === 0, actual: short(r) };
  });

  await test('API-18', 'Transact', 'Zero amount rejected', '400', async () => {
    const r = await req('POST', `/transact/${tid}`, { amount: 0, description: 'Zero' });
    return { pass: r.status === 400, actual: short(r) };
  });

  await test('API-19', 'Transact', 'More than 4 decimals rejected (1.00001)', '400', async () => {
    const r = await req('POST', `/transact/${tid}`, { amount: 1.00001, description: 'x' });
    return { pass: r.status === 400, actual: short(r) };
  });

  await test('API-20', 'Transact', 'Missing description rejected', '400', async () => {
    const r = await req('POST', `/transact/${tid}`, { amount: 1 });
    return { pass: r.status === 400, actual: short(r) };
  });

  await test('API-21', 'Transact', 'Missing amount rejected', '400', async () => {
    const r = await req('POST', `/transact/${tid}`, { description: 'x' });
    return { pass: r.status === 400, actual: short(r) };
  });

  await test('API-22', 'Transact', 'Unknown wallet', '404', async () => {
    const r = await req('POST', '/transact/00000000-0000-4000-8000-000000000000', { amount: 1, description: 'x' });
    return { pass: r.status === 404, actual: short(r) };
  });

  await test('API-23', 'Transact', 'Invalid wallet id ("abc")', '400 or 404, not 500', async () => {
    const r = await req('POST', '/transact/abc', { amount: 1, description: 'x' });
    return { pass: r.status === 400 || r.status === 404, actual: short(r) };
  });

  await test('API-24', 'Transact', 'SQL injection in description stored as plain text', '200, text echoed back unchanged', async () => {
    const d = "x'); DROP TABLE wallets;--";
    await req('POST', `/transact/${tid}`, { amount: 1, description: d });
    const list = await req('GET', `/transactions?walletId=${tid}&skip=0&limit=1`);
    return { pass: list.json?.[0]?.description === d, actual: `stored="${list.json?.[0]?.description}"` };
  });

  // ---------- /wallet/:id ----------
  await test('API-25', 'Wallet', 'Get wallet returns { id, balance, name, date }', 'exact keys, correct values', async () => {
    const r = await req('GET', `/wallet/${tid}`);
    const keys = Object.keys(r.json || {}).sort().join(',');
    return { pass: r.status === 200 && keys === 'balance,date,id,name' && r.json.name === uname('Wallet A') && isNum(r.json.balance), actual: `${short(r)} keys=${keys}` };
  });

  await test('API-26', 'Wallet', 'Unknown wallet', '404', async () => {
    const r = await req('GET', '/wallet/00000000-0000-4000-8000-000000000000');
    return { pass: r.status === 404, actual: short(r) };
  });

  // ---------- /transactions ----------
  await test('API-27', 'Transactions', 'Returns a plain array with spec fields and types', 'array of { id, walletId:string, amount:number, balance:number, description, date, type }', async () => {
    const r = await req('GET', `/transactions?walletId=${tid}&skip=0&limit=10`);
    const row = Array.isArray(r.json) ? r.json[0] : undefined;
    const ok = r.status === 200 && Array.isArray(r.json) && row && row.id !== undefined && typeof row.walletId === 'string'
      && isNum(row.amount) && isNum(row.balance) && isStr(row.description) && row.date && ['CREDIT', 'DEBIT'].includes(row.type);
    return { pass: ok, actual: Array.isArray(r.json) ? JSON.stringify(row) : short(r) };
  });

  await test('API-28', 'Transactions', 'Default order is most recent first', 'first row is latest transaction', async () => {
    const r = await req('GET', `/transactions?walletId=${tid}&skip=0&limit=50`);
    const dates = (r.json || []).map((x) => new Date(x.date).getTime());
    const sorted = dates.every((d, i) => i === 0 || dates[i - 1] >= d);
    return { pass: sorted && dates.length > 1, actual: `${dates.length} rows, descending=${sorted}` };
  });

  await test('API-29', 'Transactions', 'Setup transaction recorded (description Setup, CREDIT, amount = initial balance)', 'oldest row matches setup', async () => {
    const r = await req('GET', `/transactions?walletId=${tid}&skip=0&limit=100`);
    const last = (r.json || []).at(-1);
    return { pass: last?.description === 'Setup' && last?.type === 'CREDIT' && last?.amount === 10 && last?.balance === 10, actual: JSON.stringify(last) };
  });

  await test('API-30', 'Transactions', 'Running balances are consistent (balance[i] = balance[i-1] + amount[i])', 'no gaps', async () => {
    const r = await req('GET', `/transactions?walletId=${tid}&skip=0&limit=100`);
    const rows = [...(r.json || [])].reverse();
    let bad = 0;
    for (let i = 1; i < rows.length; i++) {
      if (Math.abs(rows[i - 1].balance + rows[i].amount - rows[i].balance) > 1e-9) bad++;
    }
    return { pass: rows.length > 1 && bad === 0, actual: `${rows.length} rows, ${bad} inconsistent` };
  });

  await test('API-31', 'Transactions', 'DEBIT rows have negative amount, CREDIT positive', 'sign matches type', async () => {
    const r = await req('GET', `/transactions?walletId=${tid}&skip=0&limit=100`);
    const wrong = (r.json || []).filter((x) => (x.type === 'DEBIT') !== (x.amount < 0));
    return { pass: wrong.length === 0, actual: `${wrong.length} mismatched` };
  });

  await test('API-32', 'Transactions', 'Pagination: skip/limit return correct non-overlapping pages', 'page sizes 3 and 3, no overlap', async () => {
    const a = await req('GET', `/transactions?walletId=${tid}&skip=0&limit=3`);
    const b = await req('GET', `/transactions?walletId=${tid}&skip=3&limit=3`);
    const ids = new Set((a.json || []).map((x) => x.id));
    const overlap = (b.json || []).some((x) => ids.has(x.id));
    return { pass: a.json?.length === 3 && b.json?.length === 3 && !overlap, actual: `page1=${a.json?.length} page2=${b.json?.length} overlap=${overlap}` };
  });

  await test('API-33', 'Transactions', 'Skip beyond total returns empty array', '200 []', async () => {
    const r = await req('GET', `/transactions?walletId=${tid}&skip=10000&limit=10`);
    return { pass: r.status === 200 && Array.isArray(r.json) && r.json.length === 0, actual: short(r) };
  });

  await test('API-34', 'Transactions', 'Sort by amount ascending', 'amounts non-decreasing', async () => {
    const r = await req('GET', `/transactions?walletId=${tid}&skip=0&limit=100&sortBy=amount&order=ASC`);
    const a = (r.json || []).map((x) => x.amount);
    return { pass: a.length > 1 && a.every((v, i) => i === 0 || a[i - 1] <= v), actual: `${short(r).slice(0, 60)} amounts=${a.join(',')}` };
  });

  await test('API-35', 'Transactions', 'Unsafe sortBy value is ignored or rejected (no SQL error)', '200 or 400, not 500', async () => {
    const r = await req('GET', `/transactions?walletId=${tid}&sortBy=${encodeURIComponent('id; DROP TABLE wallets')}`);
    return { pass: r.status === 200 || r.status === 400, actual: short(r) };
  });

  await test('API-36', 'Transactions', 'Missing walletId', '400', async () => {
    const r = await req('GET', '/transactions?skip=0&limit=10');
    return { pass: r.status === 400, actual: short(r) };
  });

  await test('API-37', 'Transactions', 'Negative skip / non-numeric limit', '400 or safely defaulted, not 500', async () => {
    const a = await req('GET', `/transactions?walletId=${tid}&skip=-5&limit=10`);
    const b = await req('GET', `/transactions?walletId=${tid}&skip=0&limit=abc`);
    return { pass: a.status !== 500 && b.status !== 500, actual: `skip=-5 → ${a.status}, limit=abc → ${b.status}` };
  });

  await test('API-38', 'Transactions', 'Transaction dates are current time (timezone check)', 'latest date within 3 min of now', async () => {
    const r = await req('GET', `/transactions?walletId=${tid}&skip=0&limit=1`);
    return { pass: closeToNow(r.json?.[0]?.date), actual: `date=${r.json?.[0]?.date}, now=${new Date().toISOString()}` };
  });

  // ---------- CSV export ----------
  await test('API-39', 'Export', 'CSV export returns every transaction with a header row', 'text/csv, rows = total + 1', async () => {
    const all = await req('GET', `/transactions?walletId=${tid}&skip=0&limit=100`);
    const r = await req('GET', `/transactions/export?walletId=${tid}`);
    const lines = r.text.trim().split(/\r?\n/);
    const ct = r.headers.get('content-type') || '';
    return { pass: r.status === 200 && ct.includes('csv') && lines.length === (all.json?.length || 0) + 1, actual: `${r.status} ${ct} lines=${lines.length} expected=${(all.json?.length || 0) + 1}` };
  });

  await test('API-40', 'Export', 'CSV escapes commas and quotes in description', 'quoted field parses back intact', async () => {
    const d = 'Lunch, "team"';
    await req('POST', `/transact/${tid}`, { amount: 1, description: d });
    const r = await req('GET', `/transactions/export?walletId=${tid}`);
    return { pass: r.text.includes('"Lunch, ""team"""'), actual: r.text.split(/\r?\n/).find((l) => l.includes('Lunch')) || 'row not found' };
  });

  // ---------- Infra ----------
  await test('API-41', 'Infra', 'CORS header present for browser clients', 'Access-Control-Allow-Origin set', async () => {
    const res = await fetch(BASE + `/wallet/${tid}`, { headers: { Origin: 'https://example.com' } });
    return { pass: !!res.headers.get('access-control-allow-origin'), actual: `ACAO=${res.headers.get('access-control-allow-origin')}` };
  });

  // ---------- Concurrency ----------
  console.log('\nConcurrency tests…');

  await test('CON-01', 'Concurrency', '20 parallel debits of -1 on balance 10', '10 succeed, 10 get 422, final balance 0, never negative', async () => {
    const c = await setup(10, 'Race');
    const rs = await Promise.all(Array.from({ length: 20 }, () => req('POST', `/transact/${c.id}`, { amount: -1, description: 'race' }, { retry429: false })));
    const ok = rs.filter((r) => r.status === 200).length;
    const insufficient = rs.filter((r) => r.status === 422).length;
    const other = rs.filter((r) => r.status !== 200 && r.status !== 422).map((r) => r.status);
    const fin = await req('GET', `/wallet/${c.id}`);
    return { pass: ok === 10 && insufficient === 10 && fin.json?.balance === 0, actual: `200=${ok} 422=${insufficient} other=[${other}] final=${fin.json?.balance}` };
  });

  await test('CON-02', 'Concurrency', '30 parallel credits of 0.0001 (lost-update + precision check)', 'final balance exactly 0.003, 31 transactions', async () => {
    const c = await setup(0, 'Credits');
    const rs = await Promise.all(Array.from({ length: 30 }, () => req('POST', `/transact/${c.id}`, { amount: 0.0001, description: 'tiny' }, { retry429: false })));
    const ok = rs.filter((r) => r.status === 200).length;
    const fin = await req('GET', `/wallet/${c.id}`);
    const list = await req('GET', `/transactions?walletId=${c.id}&skip=0&limit=100`);
    return { pass: ok === 30 && fin.json?.balance === 0.003 && list.json?.length === 31, actual: `200=${ok} final=${fin.json?.balance} txns=${list.json?.length}` };
  });

  await test('CON-03', 'Concurrency', 'Every returned balance is unique (no two requests saw the same balance)', 'no duplicate balances', async () => {
    const c = await setup(100, 'Unique');
    const rs = await Promise.all(Array.from({ length: 15 }, () => req('POST', `/transact/${c.id}`, { amount: -1, description: 'u' }, { retry429: false })));
    const bals = rs.filter((r) => r.status === 200).map((r) => r.json.balance);
    return { pass: new Set(bals).size === bals.length && bals.length === 15, actual: `${bals.length} ok, unique=${new Set(bals).size}` };
  });

  await test('CON-04', 'Concurrency', 'Parallel writes on two wallets stay isolated', 'A = 5, B = 15', async () => {
    const a = await setup(10, 'Iso A');
    const b = await setup(10, 'Iso B');
    await Promise.all([
      ...Array.from({ length: 5 }, () => req('POST', `/transact/${a.id}`, { amount: -1, description: 'a' }, { retry429: false })),
      ...Array.from({ length: 5 }, () => req('POST', `/transact/${b.id}`, { amount: 1, description: 'b' }, { retry429: false })),
    ]);
    const fa = await req('GET', `/wallet/${a.id}`);
    const fb = await req('GET', `/wallet/${b.id}`);
    return { pass: fa.json?.balance === 5 && fb.json?.balance === 15, actual: `A=${fa.json?.balance} B=${fb.json?.balance}` };
  });

  // ---------- Report ----------
  const passed = results.filter((r) => r.pass).length;
  const lines = [
    `# Test report`,
    ``,
    `Target: ${BASE}`,
    `Run at: ${new Date().toISOString()}`,
    `Result: **${passed}/${results.length} passed**${rateLimited ? ` (rate limited ${rateLimited} times)` : ''}`,
    ``,
    `| ID | Area | Test | Expected | Actual | Result |`,
    `|---|---|---|---|---|---|`,
    ...results.map((r) => `| ${r.id} | ${r.area} | ${r.name} | ${r.expected} | ${String(r.actual).replace(/\|/g, '\\|')} | ${r.pass ? 'PASS' : '**FAIL**'} |`),
  ];
  writeFileSync(new URL('./test-report.md', import.meta.url), lines.join('\n'));
  console.log(`\n${passed}/${results.length} passed. Full table written to test-report.md`);
  if (rateLimited) console.log(`Note: hit the rate limit ${rateLimited} times.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
