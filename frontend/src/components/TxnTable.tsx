import type { SortBy, SortOrder, Transaction } from '../api/transactionApi';
import { formatDate } from '../utils/formatDate';
import { formatMoney } from '../utils/formatMoney';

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
                Date {marker(sortBy, order, 'date')}
              </button>
            </th>
            <th>Description</th>
            <th>Type</th>
            <th>
              <button type="button" onClick={() => onSort('amount')}>
                Amount {marker(sortBy, order, 'amount')}
              </button>
            </th>
            <th>Balance</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="empty">
                No transactions yet.
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.id}>
                <td>{formatDate(row.date)}</td>
                <td className="desc">{row.description}</td>
                <td>
                  <span className={row.type === 'CREDIT' ? 'pill credit' : 'pill debit'}>{row.type}</span>
                </td>
                <td className="num">{formatMoney(row.amount)}</td>
                <td className="num">{formatMoney(row.balance)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

/** Returns the sort arrow for the active column. */
function marker(sortBy: SortBy, order: SortOrder, column: SortBy): string {
  if (sortBy !== column) return '';
  return order === 'ASC' ? '↑' : '↓';
}
