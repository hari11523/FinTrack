import { useEffect } from 'react';
import { Sparkles, X } from 'lucide-react';
import CategoryIcon from './CategoryIcon';
import { generateBudgetSuggestions } from '../utils/finance';
import { formatINR } from '../utils/formatters';

// Analyses recorded transactions (or starter ratios if empty) and lets
// beginner or experienced users apply smart suggested budgets in one click.
export default function BudgetAssistantModal({
  isOpen,
  transactions,
  customCategories,
  categoryMeta,
  onApplySuggestions,
  onClose,
}) {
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

  const suggestion = generateBudgetSuggestions(
    transactions,
    customCategories,
    categoryMeta
  );

  function handleApply() {
    onApplySuggestions({
      monthlyLimit: suggestion.monthlyLimit,
      categories: suggestion.categories.map((c) => ({
        category: c.category,
        limit: c.limit,
      })),
    });
    onClose();
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assistant-modal-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="summary-icon balance" style={{ width: 38, height: 38 }}>
              <Sparkles size={18} />
            </div>
            <div>
              <h3 id="assistant-modal-title" className="modal-title">
                FinTrack Budget Assistant
              </h3>
              <p className="modal-subtitle">
                {suggestion.basedOnTransactions
                  ? 'Suggested limits calculated from your recorded spending habits (+10% buffer).'
                  : 'Recommended starter monthly limits to help you get started.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close Budget Assistant"
          >
            <X size={18} />
          </button>
        </div>

        <div className="budget-info-strip">
          <div className="budget-info-row">
            <span>Suggested Overall Monthly Budget</span>
            <strong className="tabular">{formatINR(suggestion.monthlyLimit)}</strong>
          </div>
        </div>

        <div className="assistant-list">
          {suggestion.categories.map((item) => (
            <div key={item.category} className="assistant-row">
              <div className="assistant-cat">
                <span
                  className="onboarding-cat-dot"
                  style={{ backgroundColor: item.bg, color: item.color }}
                >
                  <CategoryIcon category={item.category} size={14} />
                </span>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>{item.category}</div>
                  {item.spent > 0 && (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Current spend: {formatINR(item.spent)}
                    </div>
                  )}
                </div>
              </div>
              <strong className="tabular" style={{ fontSize: 14 }}>
                {formatINR(item.limit)}
              </strong>
            </div>
          ))}
        </div>

        <div className="modal-actions" style={{ marginTop: 18 }}>
          <button type="button" className="secondary-btn" onClick={onClose}>
            Not Now
          </button>
          <button type="button" className="primary-btn" onClick={handleApply}>
            Apply Suggested Budgets
          </button>
        </div>
      </div>
    </div>
  );
}
