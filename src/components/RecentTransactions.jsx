import { Pencil, Trash2 } from 'lucide-react';
import CategoryIcon from './CategoryIcon';
import { CATEGORY_META } from '../data/sampleData';
import { formatDate, formatINR } from '../utils/formatters';

// Reusable table that renders either a compact read-only list (on Dashboard)
// or the full interactive list with Edit/Delete actions (on Transactions page).
export default function RecentTransactions({
  items,
  showPaymentMethod = false,
  categoryMeta = CATEGORY_META,
  onEdit,
  onDelete,
}) {
  const showActions = Boolean(onEdit || onDelete);

  if (!items || items.length === 0) {
    return (
      <div className="empty-state">
        <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>No matching transactions</p>
        <p style={{ marginTop: 4 }}>
          Try adjusting your search or filters, or add a new transaction.
        </p>
      </div>
    );
  }

  return (
    <div className="table-scroll">
      <table className="tx-table">
        <thead>
          <tr>
            <th>Transaction</th>
            <th>Category</th>
            {showPaymentMethod && <th>Method</th>}
            <th>Date</th>
            <th>Status</th>
            <th className="align-right">Amount</th>
            {showActions && <th className="align-right">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((tx) => {
            const meta = categoryMeta[tx.category] || {
              color: '#475569',
              bg: '#f1f5f9',
            };
            const isIncome = tx.type === 'income';

            return (
              <tr key={tx.id}>
                <td>
                  <div className="tx-title-cell">
                    <div
                      className="tx-icon-box"
                      style={{ backgroundColor: meta.bg, color: meta.color }}
                    >
                      <CategoryIcon category={tx.category} size={17} />
                    </div>
                    <div>
                      <div className="tx-title">{tx.title}</div>
                      {!showPaymentMethod && (
                        <div className="tx-meta">{tx.paymentMethod}</div>
                      )}
                    </div>
                  </div>
                </td>
                <td>
                  <span
                    className="category-badge"
                    style={{ backgroundColor: meta.bg, color: meta.color }}
                  >
                    {tx.category}
                  </span>
                </td>
                {showPaymentMethod && (
                  <td style={{ color: 'var(--text-secondary)' }}>{tx.paymentMethod}</td>
                )}
                <td style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                  {formatDate(tx.date)}
                </td>
                <td>
                  <span
                    className={`status-badge ${tx.status === 'Completed' ? 'completed' : 'pending'}`}
                  >
                    {tx.status}
                  </span>
                </td>
                <td className={`align-right tx-amount tabular ${isIncome ? 'income' : 'expense'}`}>
                  {formatINR(isIncome ? tx.amount : -tx.amount, { showSign: true })}
                </td>
                {showActions && (
                  <td className="align-right">
                    <div className="row-actions">
                      {onEdit && (
                        <button
                          type="button"
                          className="icon-action-btn edit"
                          onClick={() => onEdit(tx)}
                          aria-label={`Edit ${tx.title}`}
                          title="Edit transaction"
                        >
                          <Pencil size={15} />
                        </button>
                      )}
                      {onDelete && (
                        <button
                          type="button"
                          className="icon-action-btn delete"
                          onClick={() => onDelete(tx)}
                          aria-label={`Delete ${tx.title}`}
                          title="Delete transaction"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
