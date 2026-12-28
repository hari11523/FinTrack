import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { formatINR } from '../utils/formatters';

// Reusable confirmation modal shown before deleting a transaction.
export default function ConfirmDialog({ transaction, onConfirm, onCancel }) {
  useEffect(() => {
    if (!transaction) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onCancel();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [transaction, onCancel]);

  if (!transaction) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-title"
      onClick={onCancel}
    >
      <div className="modal-card modal-card-sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="summary-icon expense" style={{ width: 38, height: 38 }}>
              <AlertTriangle size={18} />
            </div>
            <h3 id="confirm-delete-title" className="modal-title">
              Delete Transaction?
            </h3>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
          >
            <X size={18} />
          </button>
        </div>

        <p className="confirm-message">
          Are you sure you want to permanently delete{' '}
          <strong>{transaction.title}</strong> (
          <span className="tabular">{formatINR(transaction.amount)}</span>)? This will
          immediately update your balances, budgets, and charts.
        </p>

        <div className="modal-actions">
          <button type="button" className="secondary-btn" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="danger-btn"
            onClick={() => onConfirm(transaction.id)}
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
