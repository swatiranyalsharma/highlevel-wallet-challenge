import type { SortBy, SortOrder, Transaction } from '../api/transactionApi';
import { formatDate } from '../utils/formatDate';
import { formatMoney, formatSigned } from '../utils/formatMoney';

type Props = {
  rows: Transaction[];
  sortBy: SortBy;
  order: SortOrder;
  onSort: (column: SortBy) => void;
};

/** Renders the transaction table; Date and Amount are sortable (spec UI #6.2). */
export function TxnTable({ rows, sortBy, order, onSort }: Props) {
  return (
    <div className="table-wrap">
      <table className="txn-table">
        <colgroup>
          <col className="w-type" />
          <col className="w-amount" />
          <col className="w-desc" />
          <col className="w-date" />
          <col className="w-balance" />
        </colgroup>
        <thead>
          <tr>
            <th className="col-type">Type</th>
            <th className="col-num" aria-sort={ariaSort(sortBy, order, 'amount')}>
              <button type="button" onClick={() => onSort('amount')}>
                Amount <span className={sortBy === 'amount' ? 'sort-on' : 'sort-off'}>{marker(sortBy, order, 'amount')}</span>
              </button>
            </th>
            <th className="col-desc">Description</th>
            <th className="col-date" aria-sort={ariaSort(sortBy, order, 'date')}>
              <button type="button" onClick={() => onSort('date')}>
                Date <span className={sortBy === 'date' ? 'sort-on' : 'sort-off'}>{marker(sortBy, order, 'date')}</span>
              </button>
            </th>
            <th className="col-num">Balance</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="col-type">
                <span className={row.type === 'CREDIT' ? 'pill credit' : 'pill debit'}>
                  {row.type === 'CREDIT' ? 'Credit' : 'Debit'}
                </span>
              </td>
              <td className={row.type === 'CREDIT' ? 'col-num amt plus' : 'col-num amt minus'}>
                {formatSigned(row.type, row.amount)}
              </td>
              <td className="col-desc" title={row.description}>
                {row.description || <span className="muted">—</span>}
              </td>
              <td className="col-date">
                <time dateTime={row.date}>{formatDate(row.date)}</time>
              </td>
              <td className="col-num">{formatMoney(row.balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Returns the sort arrow. Inactive columns keep a neutral arrow. */
function marker(sortBy: SortBy, order: SortOrder, column: SortBy): string {
  if (sortBy !== column) return '↕';
  return order === 'ASC' ? '↑' : '↓';
}

/** Exposes the active sort to assistive tech. */
function ariaSort(sortBy: SortBy, order: SortOrder, column: SortBy): 'ascending' | 'descending' | 'none' {
  if (sortBy !== column) return 'none';
  return order === 'ASC' ? 'ascending' : 'descending';
}
