import { useEffect, useState } from 'react';
import { Tag, X } from 'lucide-react';
import {
  CUSTOM_CATEGORY_COLORS,
  DEFAULT_CUSTOM_EXPENSE_BUDGET,
} from '../utils/finance';

// Reusable modal to create a custom Income or Expense category.
// Custom expense categories also get a monthly budget limit so they appear
// in Budgets, Analytics, Reports, and all spending charts immediately.
export default function CategoryModal({
  isOpen,
  defaultType = 'expense',
  existingNames = [],
  existingIncomeNames = null,
  existingExpenseNames = null,
  onSave,
  onClose,
}) {
  const [type, setType] = useState(defaultType);
  const [name, setName] = useState('');
  const [colorIndex, setColorIndex] = useState(2); // Blue default
  const [budgetLimit, setBudgetLimit] = useState(String(DEFAULT_CUSTOM_EXPENSE_BUDGET));
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setType(defaultType);
      setName('');
      setColorIndex(defaultType === 'income' ? 0 : 2);
      setBudgetLimit(String(DEFAULT_CUSTOM_EXPENSE_BUDGET));
      setErrors({});
      setIsSubmitting(false);
    }
  }, [isOpen, defaultType]);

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

  const selectedSwatch = CUSTOM_CATEGORY_COLORS[colorIndex] || CUSTOM_CATEGORY_COLORS[0];

  function getNamesForType(targetType) {
    if (targetType === 'income' && Array.isArray(existingIncomeNames)) {
      return existingIncomeNames;
    }
    if (targetType === 'expense' && Array.isArray(existingExpenseNames)) {
      return existingExpenseNames;
    }
    return existingNames;
  }

  function validate() {
    const nextErrors = {};
    const trimmedName = name.trim();
    const namesForType = getNamesForType(type);

    if (!trimmedName) {
      nextErrors.name = 'Category name is required.';
    } else if (trimmedName.length < 2) {
      nextErrors.name = 'Category name must be at least 2 characters.';
    } else if (trimmedName.length > 28) {
      nextErrors.name = 'Category name must be 28 characters or fewer.';
    } else if (
      namesForType.some(
        (existing) => existing.trim().toLowerCase() === trimmedName.toLowerCase()
      )
    ) {
      nextErrors.name = `An ${type} category with this name already exists.`;
    }

    if (type === 'expense') {
      const trimmedBudget = String(budgetLimit).trim();
      const numericBudget = Number(trimmedBudget);
      if (!trimmedBudget) {
        nextErrors.budgetLimit = 'Monthly budget limit is required.';
      } else if (!Number.isFinite(numericBudget) || numericBudget <= 0) {
        nextErrors.budgetLimit = 'Budget limit must be greater than ₹0.';
      }
    }

    return nextErrors;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;

    const validationErrors = validate();

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const payload = {
      name: name.trim(),
      type,
      color: selectedSwatch.color,
      bg: selectedSwatch.bg,
    };

    if (type === 'expense') {
      payload.budgetLimit = Math.round(Number(budgetLimit) * 100) / 100;
    }

    setIsSubmitting(true);
    try {
      await onSave(payload);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="category-modal-title"
      onClick={onClose}
    >
      <div className="modal-card modal-card-sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              className="tx-icon-box"
              style={{ backgroundColor: selectedSwatch.bg, color: selectedSwatch.color }}
            >
              <Tag size={18} />
            </div>
            <div>
              <h3 id="category-modal-title" className="modal-title">
                Add Custom Category
              </h3>
              <p className="modal-subtitle">
                Available across transactions, charts, budgets, and reports.
              </p>
            </div>
          </div>

          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close category modal"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form" noValidate>
          <div className="form-field">
            <label className="form-label">Category Type</label>
            <div className="type-toggle-group" role="group" aria-label="Category type">
              <button
                type="button"
                className={`type-toggle-btn ${type === 'expense' ? 'active expense' : ''}`}
                onClick={() => {
                  setType('expense');
                  if (errors.budgetLimit) setErrors((prev) => ({ ...prev, budgetLimit: undefined }));
                }}
              >
                Expense
              </button>
              <button
                type="button"
                className={`type-toggle-btn ${type === 'income' ? 'active income' : ''}`}
                onClick={() => {
                  setType('income');
                  if (errors.budgetLimit) setErrors((prev) => ({ ...prev, budgetLimit: undefined }));
                }}
              >
                Income
              </button>
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="cat-name-input" className="form-label">
              Category Name
            </label>
            <input
              id="cat-name-input"
              type="text"
              className={`form-input ${errors.name ? 'has-error' : ''}`}
              placeholder={type === 'income' ? 'e.g., Rental Income' : 'e.g., Education'}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              autoFocus
            />
            {errors.name && <span className="form-error">{errors.name}</span>}
          </div>

          {type === 'expense' && (
            <div className="form-field">
              <label htmlFor="cat-budget-input" className="form-label">
                Monthly Budget Limit (₹)
              </label>
              <input
                id="cat-budget-input"
                type="number"
                step="any"
                min="0"
                className={`form-input tabular ${errors.budgetLimit ? 'has-error' : ''}`}
                placeholder="e.g., 5000"
                value={budgetLimit}
                onChange={(e) => {
                  setBudgetLimit(e.target.value);
                  if (errors.budgetLimit) {
                    setErrors((prev) => ({ ...prev, budgetLimit: undefined }));
                  }
                }}
              />
              {errors.budgetLimit ? (
                <span className="form-error">{errors.budgetLimit}</span>
              ) : (
                <span className="form-hint">
                  Your overall monthly budget stays unchanged — adjust it anytime on Budgets.
                </span>
              )}
            </div>
          )}

          <div className="form-field">
            <label className="form-label">Chart &amp; Badge Color</label>
            <div className="color-swatch-row" role="group" aria-label="Choose category color">
              {CUSTOM_CATEGORY_COLORS.map((swatch, idx) => (
                <button
                  key={swatch.label}
                  type="button"
                  className={`color-swatch-btn ${colorIndex === idx ? 'selected' : ''}`}
                  style={{ backgroundColor: swatch.color }}
                  onClick={() => setColorIndex(idx)}
                  aria-label={swatch.label}
                  aria-pressed={colorIndex === idx}
                  title={swatch.label}
                />
              ))}
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="secondary-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary-btn" disabled={isSubmitting}>
              {isSubmitting ? 'Adding...' : 'Add Category'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
