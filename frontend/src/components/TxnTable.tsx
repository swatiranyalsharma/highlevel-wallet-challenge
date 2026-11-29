import type { SortBy, SortOrder, Transaction } from '../api/transactionApi';
import { formatDate } from '../utils/formatDate';
import { formatMoney, formatSigned } from '../utils/formatMoney';

type Props = {
  rows: Transaction[];
  sortBy: SortBy;
  order: SortOrder;
  onSort: (column: SortBy) => void;
};

/** Renders the transaction table with sortable Date and Amount headers. */
export function TxnTable({ rows, sortBy, order, onSort }: Props) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>
              <button type="button" onClick={() => onSort('date')}>
                Date <span className={sortBy === 'date' ? 'sort-on' : 'sort-off'}>{marker(sortBy, order, 'date')}</span>
              </button>
            </th>
            <th>Description</th>
            <th>Type</th>
            <th>
              <button type="button" onClick={() => onSort('amount')}>
                Amount <span className={sortBy === 'amount' ? 'sort-on' : 'sort-off'}>{marker(sortBy, order, 'amount')}</span>
              </button>
            </th>
            <th>Balance</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{formatDate(row.date)}</td>
              <td className="desc">{row.description}</td>
              <td>
                <span className={row.type === 'CREDIT' ? 'pill credit' : 'pill debit'}>{row.type}</span>
              </td>
              <td className={row.type === 'CREDIT' ? 'num amt plus' : 'num amt minus'}>
                {formatSigned(row.type, row.amount)}
              </td>
              <td className="num">{formatMoney(row.balance)}</td>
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
