import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
} from '../utils/finance';
import { generateClientTransactionId } from '../services/financeService';
import {
  formatMonthYear,
  getCurrentYearMonth,
  getDefaultDateForMonth,
  getMonthBounds,
  isDateInMonth,
} from '../utils/dateUtils';

function buildInitialForm(initialTransaction, expenseCategories, selectedMonth) {
  if (initialTransaction) {
    return {
      type: initialTransaction.type,
      title: initialTransaction.title,
      amount: String(initialTransaction.amount),
      category: initialTransaction.category,
      date: initialTransaction.date,
      paymentMethod: initialTransaction.paymentMethod,
    };
  }

  return {
    type: 'expense',
    title: '',
    amount: '',
    category: expenseCategories[0] || EXPENSE_CATEGORIES[0],
    date: getDefaultDateForMonth(selectedMonth.year, selectedMonth.month),
    paymentMethod: PAYMENT_METHODS[0],
  };
}

// Reusable modal for both creating a new transaction and editing an existing one.
export default function TransactionModal({
  isOpen,
  mode = 'add',
  initialTransaction = null,
  selectedMonth: selectedMonthProp,
  incomeCategories = INCOME_CATEGORIES,
  expenseCategories = EXPENSE_CATEGORIES,
  onSave,
  onClose,
}) {
  const selectedMonth = selectedMonthProp || getCurrentYearMonth();
  const { minDate, maxDate } = getMonthBounds(selectedMonth.year, selectedMonth.month);
  const monthLabel = formatMonthYear(selectedMonth.year, selectedMonth.month);

  const [form, setForm] = useState(() =>
    buildInitialForm(initialTransaction, expenseCategories, selectedMonth)
  );
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Stable client_id generated once per Add modal session so retries after a
  // network failure always send the exact same idempotency identifier.
  const draftClientIdRef = useRef(null);

  // Reset form fields whenever the modal opens, the edited transaction changes, or month changes
  useEffect(() => {
    if (isOpen) {
      setForm(buildInitialForm(initialTransaction, expenseCategories, selectedMonth));
      setErrors({});
      setIsSubmitting(false);
      draftClientIdRef.current = initialTransaction
        ? initialTransaction.clientId || initialTransaction.id
        : generateClientTransactionId();
    }
  }, [isOpen, initialTransaction, expenseCategories, selectedMonth.year, selectedMonth.month]);

  // Allow closing with the Escape key for good accessibility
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

  const categories = form.type === 'income' ? incomeCategories : expenseCategories;

  function handleTypeChange(nextType) {
    const nextCategories = nextType === 'income' ? incomeCategories : expenseCategories;
    setForm((prev) => ({
      ...prev,
      type: nextType,
      category: nextCategories.includes(prev.category) ? prev.category : nextCategories[0],
    }));
    setErrors((prev) => ({ ...prev, category: undefined }));
  }

  function handleFieldChange(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  }

  function validate() {
    const nextErrors = {};
    const trimmedTitle = form.title.trim();
    const numericAmount = Number(form.amount);

    if (!trimmedTitle) {
      nextErrors.title = 'Description is required.';
    } else if (trimmedTitle.length < 2) {
      nextErrors.title = 'Description must be at least 2 characters.';
    }

    if (form.amount === '' || form.amount.trim() === '') {
      nextErrors.amount = 'Amount is required.';
    } else if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      nextErrors.amount = 'Amount must be greater than ₹0.';
    }

    if (!form.category) {
      nextErrors.category = 'Please select a category.';
    } else if (!categories.includes(form.category)) {
      nextErrors.category = `Selected category does not match ${form.type} type.`;
    }

    if (!form.date || !/^\d{4}-\d{2}-\d{2}$/.test(form.date)) {
      nextErrors.date = 'Please choose a valid date.';
    } else if (!isDateInMonth(form.date, selectedMonth.year, selectedMonth.month)) {
      nextErrors.date = `Date must be within ${monthLabel} (${minDate} to ${maxDate}).`;
    }

    if (!form.paymentMethod) {
      nextErrors.paymentMethod = 'Please select a payment method.';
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

    setIsSubmitting(true);
    try {
      const stableClientId =
        draftClientIdRef.current ||
        initialTransaction?.clientId ||
        initialTransaction?.id ||
        generateClientTransactionId();
      draftClientIdRef.current = stableClientId;

      await onSave({
        ...(initialTransaction
          ? {
              id: initialTransaction.id,
              dbId: initialTransaction.dbId,
              clientId: stableClientId,
              status: initialTransaction.status,
            }
          : {
              id: stableClientId,
              clientId: stableClientId,
              status: 'Completed',
            }),
        type: form.type,
        title: form.title.trim(),
        amount: Math.round(Number(form.amount) * 100) / 100,
        category: form.category,
        date: form.date,
        paymentMethod: form.paymentMethod,
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  const isEdit = mode === 'edit';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 id="tx-modal-title" className="modal-title">
              {isEdit ? 'Edit Transaction' : 'Add Transaction'}
            </h3>
            <p className="modal-subtitle">
              {isEdit
                ? 'Update the details below. Totals and charts update automatically.'
                : 'Record a new income or expense entry in INR (₹).'}
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form" noValidate>
          {/* Transaction Type */}
          <div className="form-field">
            <label className="form-label">Transaction Type</label>
            <div className="type-toggle-group" role="group" aria-label="Transaction type">
              <button
                type="button"
                className={`type-toggle-btn ${form.type === 'expense' ? 'active expense' : ''}`}
                onClick={() => handleTypeChange('expense')}
              >
                Expense
              </button>
              <button
                type="button"
                className={`type-toggle-btn ${form.type === 'income' ? 'active income' : ''}`}
                onClick={() => handleTypeChange('income')}
              >
                Income
              </button>
            </div>
          </div>

          {/* Description */}
          <div className="form-field">
            <label htmlFor="tx-title" className="form-label">
              Description
            </label>
            <input
              id="tx-title"
              type="text"
              className={`form-input ${errors.title ? 'has-error' : ''}`}
              placeholder={
                form.type === 'income'
                  ? 'e.g., Freelance Project Payment'
                  : 'e.g., Grocery Shopping at DMart'
              }
              value={form.title}
              onChange={(e) => handleFieldChange('title', e.target.value)}
              autoFocus
            />
            {errors.title && <span className="form-error">{errors.title}</span>}
          </div>

          {/* Amount & Date */}
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="tx-amount" className="form-label">
                Amount (₹)
              </label>
              <input
                id="tx-amount"
                type="number"
                step="any"
                min="0"
                className={`form-input tabular ${errors.amount ? 'has-error' : ''}`}
                placeholder="e.g., 2500"
                value={form.amount}
                onChange={(e) => handleFieldChange('amount', e.target.value)}
              />
              {errors.amount && <span className="form-error">{errors.amount}</span>}
            </div>

            <div className="form-field">
              <label htmlFor="tx-date" className="form-label">
                Date ({monthLabel})
              </label>
              <input
                id="tx-date"
                type="date"
                min={minDate}
                max={maxDate}
                className={`form-input ${errors.date ? 'has-error' : ''}`}
                value={form.date}
                onChange={(e) => handleFieldChange('date', e.target.value)}
              />
              {errors.date && <span className="form-error">{errors.date}</span>}
            </div>
          </div>

          {/* Category & Payment Method */}
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="tx-category" className="form-label">
                Category
              </label>
              <select
                id="tx-category"
                className={`form-input ${errors.category ? 'has-error' : ''}`}
                value={form.category}
                onChange={(e) => handleFieldChange('category', e.target.value)}
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              {errors.category && <span className="form-error">{errors.category}</span>}
            </div>

            <div className="form-field">
              <label htmlFor="tx-method" className="form-label">
                Payment Method
              </label>
              <select
                id="tx-method"
                className={`form-input ${errors.paymentMethod ? 'has-error' : ''}`}
                value={form.paymentMethod}
                onChange={(e) => handleFieldChange('paymentMethod', e.target.value)}
              >
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
              {errors.paymentMethod && (
                <span className="form-error">{errors.paymentMethod}</span>
              )}
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="secondary-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary-btn" disabled={isSubmitting}>
              {isEdit ? 'Save Changes' : 'Add Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
