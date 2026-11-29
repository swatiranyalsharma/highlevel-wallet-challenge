/** A short explanation of the wallet, shown beside the form on a wide screen. */
export function ProductBlurb() {
  return (
    <aside className="blurb">
      <p className="kicker">Wallet</p>
      <h2>Balances you can trust</h2>
      <p>Every amount is precise to 4 decimals. Credits and debits are concurrency-safe, so two spends cannot overdraw the same wallet.</p>
    </aside>
  );
}
