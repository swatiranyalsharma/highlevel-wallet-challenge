# Test report

Target: http://localhost:3000
Run at: 2026-11-29T13:26:50.998Z
Result: **45/45 passed**

| ID | Area | Test | Expected | Actual | Result |
|---|---|---|---|---|---|
| API-01 | Setup | Create wallet with 4-decimal balance (20.5612) | 200, balance 20.5612, all fields | 200 {"id":"122","balance":20.5612,"name":"Hello world","date":"2026-11-29T13:26:50.000Z","transactionId":"394"} | PASS |
| API-02 | Setup | Field names exactly { id, balance, transactionId, name, date } | exact keys | balance,date,id,name,transactionId | PASS |
| API-03 | Setup | ids returned as strings (spec examples use strings) | id and transactionId are strings | id:string transactionId:string | PASS |
| API-04 | Setup | Setup date is current time (timezone check) | date within 3 min of now | date=2026-11-29T13:26:50.000Z, now=2026-11-29T13:26:50.859Z | PASS |
| API-05 | Setup | Balance omitted defaults to 0 | 200, balance 0 | 200 {"id":"123","balance":0,"name":"No balance","date":"2026-11-29T13:26:50.000Z","transactionId":"395"} | PASS |
| API-06 | Setup | Missing name rejected | 400 | 400 {"error":"name is required"} | PASS |
| API-07 | Setup | Whitespace-only name rejected | 400 | 400 {"error":"name must be 1–100 characters"} | PASS |
| API-08 | Setup | Negative balance rejected | 400 | 400 {"error":"balance must be greater than or equal to 0"} | PASS |
| API-09 | Setup | More than 4 decimals rejected (1.12345) | 400 | 400 {"error":"balance must be a number with at most 4 decimal places"} | PASS |
| API-10 | Setup | Non-numeric balance rejected ("abc") | 400 | 400 {"error":"balance must be a number with at most 4 decimal places"} | PASS |
| API-11 | Setup | Malformed JSON body handled | 400, not 500 | 400 | PASS |
| API-12 | Transact | Credit 2.4 → balance 12.4 (spec example) | 200 { balance: 12.4, transactionId } | 200 {"balance":12.4,"transactionId":"397"} keys=balance,transactionId | PASS |
| API-13 | Transact | Debit -2.4 → balance 10 | 200, balance 10 | 200 {"balance":10,"transactionId":"398"} | PASS |
| API-14 | Transact | Floating point: 0.1 + 0.2 credits give exactly +0.3 | balance 10.3 | 200 {"balance":10.3,"transactionId":"400"} | PASS |
| API-15 | Transact | Precision: 4.1203 + 0.321 + 1.0045 (spec values) | balance 15.7458 | 200 {"balance":15.7458,"transactionId":"403"} | PASS |
| API-16 | Transact | Insufficient balance rejected | 422, balance unchanged | 422 {"error":"Insufficient balance"} \| balance after=15.7458 | PASS |
| API-17 | Transact | Debit exactly to zero allowed | 200, balance 0 | 200 {"balance":0,"transactionId":"405"} | PASS |
| API-18 | Transact | Zero amount rejected | 400 | 400 {"error":"amount must not be zero"} | PASS |
| API-19 | Transact | More than 4 decimals rejected (1.00001) | 400 | 400 {"error":"amount must be a number with at most 4 decimal places"} | PASS |
| API-20 | Transact | Missing description rejected | 400 | 400 {"error":"description is required"} | PASS |
| API-21 | Transact | Missing amount rejected | 400 | 400 {"error":"amount is required"} | PASS |
| API-22 | Transact | Unknown wallet | 404 | 404 {"error":"Wallet not found"} | PASS |
| API-23 | Transact | Invalid wallet id ("abc") | 400 or 404, not 500 | 400 {"error":"Invalid wallet id"} | PASS |
| API-24 | Transact | SQL injection in description stored as plain text | 200, text echoed back unchanged | stored="x'); DROP TABLE wallets;--" | PASS |
| API-25 | Wallet | Get wallet returns { id, balance, name, date } | exact keys, correct values | 200 {"id":"124","balance":16.7458,"name":"Wallet A","date":"2026-11-29T13:26:50.000Z"} keys=balance,date,id,name | PASS |
| API-26 | Wallet | Unknown wallet | 404 | 404 {"error":"Wallet not found"} | PASS |
| API-27 | Transactions | Returns a plain array with spec fields and types | array of { id, walletId:string, amount:number, balance:number, description, date, type } | {"id":"406","walletId":"124","amount":1,"balance":16.7458,"description":"x'); DROP TABLE wallets;--","date":"2026-11-29T13:26:50.000Z","type":"CREDIT"} | PASS |
| API-28 | Transactions | Default order is most recent first | first row is latest transaction | 9 rows, descending=true | PASS |
| API-29 | Transactions | Setup transaction recorded (description Setup, CREDIT, amount = initial balance) | oldest row matches setup | {"id":"396","walletId":"124","amount":10,"balance":10,"description":"Setup","date":"2026-11-29T13:26:50.000Z","type":"CREDIT"} | PASS |
| API-30 | Transactions | Running balances are consistent (balance[i] = balance[i-1] + amount[i]) | no gaps | 9 rows, 0 inconsistent | PASS |
| API-31 | Transactions | DEBIT rows have negative amount, CREDIT positive | sign matches type | 0 mismatched | PASS |
| API-32 | Transactions | Pagination: skip/limit return correct non-overlapping pages | page sizes 3 and 3, no overlap | page1=3 page2=3 overlap=false | PASS |
| API-33 | Transactions | Skip beyond total returns empty array | 200 [] | 200 [] | PASS |
| API-34 | Transactions | Sort by amount ascending | amounts non-decreasing | 200 [{"id":"398","walletId":"124","amount":-2.4,"balance":10 amounts=-2.4,0.1,0.2,0.321,1,1.0045,2.4,4.1203,10 | PASS |
| API-35 | Transactions | Unsafe sortBy value is ignored or rejected (no SQL error) | 200 or 400, not 500 | 400 {"error":"sortBy must be date or amount"} | PASS |
| API-36 | Transactions | Missing walletId | 400 | 400 {"error":"Invalid wallet id"} | PASS |
| API-37 | Transactions | Negative skip / non-numeric limit | 400 or safely defaulted, not 500 | skip=-5 → 400, limit=abc → 400 | PASS |
| API-38 | Transactions | Transaction dates are current time (timezone check) | latest date within 3 min of now | date=2026-11-29T13:26:50.000Z, now=2026-11-29T13:26:50.915Z | PASS |
| API-39 | Export | CSV export returns every transaction with a header row | text/csv, rows = total + 1 | 200 text/csv; charset=utf-8 lines=10 expected=10 | PASS |
| API-40 | Export | CSV escapes commas and quotes in description | quoted field parses back intact | 2026-11-29T13:26:50.000Z,"Lunch, ""team""",CREDIT,1.0000,17.7458 | PASS |
| API-41 | Infra | CORS header present for browser clients | Access-Control-Allow-Origin set | ACAO=* | PASS |
| CON-01 | Concurrency | 20 parallel debits of -1 on balance 10 | 10 succeed, 10 get 422, final balance 0, never negative | 200=10 422=10 other=[] final=0 | PASS |
| CON-02 | Concurrency | 30 parallel credits of 0.0001 (lost-update + precision check) | final balance exactly 0.003, 31 transactions | 200=30 final=0.003 txns=31 | PASS |
| CON-03 | Concurrency | Every returned balance is unique (no two requests saw the same balance) | no duplicate balances | 15 ok, unique=15 | PASS |
| CON-04 | Concurrency | Parallel writes on two wallets stay isolated | A = 5, B = 15 | A=5 B=15 | PASS |