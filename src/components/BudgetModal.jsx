import { useEffect, useState } from 'react';
import { Wallet, X } from 'lucide-react';
import CategoryIcon from './CategoryIcon';
import { formatINR } from '../utils/formatters';

// Reusable modal for editing either:
// 1. Overall monthly spending limit (mode = "overall")
// 2. An individual category monthly budget (mode = "category")
export default function BudgetModal({
  isOpen,
  mode = 'overall',
  currentLimit = 0,
  categoryMeta = null,
  categorySum = 0,
  onSave,
  onClose,
}) {
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setAmount(currentLimit > 0 ? String(currentLimit) : '');
      setError('');
      setIsSubmitting(false);
    }
  }, [isOpen, currentLimit, mode, categoryMeta?.category]);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isCategory = mode === 'category' && categoryMeta;

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmed = String(amount).trim();
    const numericValue = Number(trimmed);

    if (!trimmed) {
      setError('Budget amount is required.');
      return;
    }

    if (!Number.isFinite(numericValue) || numericValue <= 0) {
      setError('Budget amount must be greater than ₹0.');
      return;
    }

    const rounded = Math.round(numericValue * 100) / 100;
    setIsSubmitting(true);
    try {
      await onSave(rounded);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="budget-modal-title"
      onClick={onClose}
    >
      <div className="modal-card modal-card-sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {isCategory ? (
              <div
                className="tx-icon-box"
                style={{ backgroundColor: categoryMeta.bg, color: categoryMeta.color }}
              >
                <CategoryIcon category={categoryMeta.category} size={18} />
              </div>
            ) : (
              <div className="summary-icon budget" style={{ width: 38, height: 38 }}>
                <Wallet size={18} />
              </div>
            )}
            <div>
              <h3 id="budget-modal-title" className="modal-title">
                {isCategory ? `Edit ${categoryMeta.category} Budget` : 'Edit Monthly Budget'}
              </h3>
              <p className="modal-subtitle">
                {isCategory
                  ? 'Update the monthly spending limit for this category.'
                  : 'Set your overall monthly spending target in INR (₹).'}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close budget modal"
          >
            <X size={18} />
          </button>
        </div>

        <div className="budget-info-strip">
          <div className="budget-info-row">
            <span>{isCategory ? 'Category' : 'Current monthly budget'}</span>
            <strong className={isCategory ? undefined : 'tabular'}>
              {isCategory ? categoryMeta.category : formatINR(currentLimit)}
            </strong>
          </div>
          {isCategory ? (
            <div className="budget-info-row">
              <span>Current budget</span>
              <strong className="tabular">{formatINR(currentLimit)}</strong>
            </div>
          ) : (
            <div className="budget-info-row">
              <span>Sum of category budgets</span>
              <strong className="tabular">{formatINR(categorySum)}</strong>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="modal-form" noValidate>
          <div className="form-field">
            <label htmlFor="budget-limit-input" className="form-label">
              {isCategory ? 'New Category Budget (₹)' : 'New Overall Monthly Budget (₹)'}
            </label>
            <input
              id="budget-limit-input"
              type="number"
              step="any"
              min="0"
              className={`form-input tabular ${error ? 'has-error' : ''}`}
              placeholder="e.g., 85000"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                if (error) setError('');
              }}
              autoFocus
            />
            {error && <span className="form-error">{error}</span>}
          </div>

          <div className="modal-actions">
            <button type="button" className="secondary-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary-btn" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : 'Save Budget'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
