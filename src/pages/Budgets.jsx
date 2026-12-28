import { useState } from 'react';
import { Wallet, ArrowUpRight, AlertCircle, Pencil, Tag, Sparkles } from 'lucide-react';
import SummaryCard from '../components/SummaryCard';
import BudgetProgressBar from '../components/BudgetProgressBar';
import CategoryIcon from '../components/CategoryIcon';
import BudgetModal from '../components/BudgetModal';
import CategoryModal from '../components/CategoryModal';
import { formatINR, formatPercent } from '../utils/formatters';

export default function Budgets({
  summary,
  budgets,
  availableCategories,
  budgetExperience = 'experienced',
  onUpdateOverallBudget,
  onUpdateCategoryBudget,
  onAddCategory,
  onOpenBudgetAssistant,
}) {
  const [modalState, setModalState] = useState({
    isOpen: false,
    mode: 'overall', // 'overall' | 'category'
    categoryItem: null,
  });
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);

  const hasBudget = summary.hasMonthlyBudget;
  const totalRemaining = hasBudget ? summary.monthlyBudget - summary.totalExpenses : 0;
  const overBudgetCount = budgets.filter((b) => b.status === 'over').length;
  const categoryBudgetSum = budgets.reduce((sum, b) => sum + b.limit, 0);

  function openOverallEditor() {
    setModalState({ isOpen: true, mode: 'overall', categoryItem: null });
  }

  function openCategoryEditor(budgetItem) {
    setModalState({ isOpen: true, mode: 'category', categoryItem: budgetItem });
  }

  function closeModal() {
    setModalState({ isOpen: false, mode: 'overall', categoryItem: null });
  }

  async function handleSaveBudget(newLimit) {
    const ok =
      modalState.mode === 'category' && modalState.categoryItem
        ? await onUpdateCategoryBudget(modalState.categoryItem.category, newLimit)
        : await onUpdateOverallBudget(newLimit);
    if (ok) {
      closeModal();
    }
  }

  return (
    <>
      <div className="report-toolbar">
        <div>
          <h3 className="card-title">Monthly Budget Plan</h3>
          <p className="card-subtitle">
            Manage your overall spending target, category limits, or use Budget Assistant
          </p>
        </div>
        <div className="header-actions-group">
          <button
            type="button"
            className="secondary-btn"
            onClick={onOpenBudgetAssistant}
          >
            <Sparkles size={15} />
            Budget Assistant
          </button>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => setIsCategoryModalOpen(true)}
          >
            <Tag size={15} />
            Add Category
          </button>
          <button type="button" className="primary-btn" onClick={openOverallEditor}>
            <Pencil size={15} />
            {hasBudget ? 'Edit Budget' : 'Set Budget'}
          </button>
        </div>
      </div>

      <section className="summary-grid-3" aria-label="Budget overview">
        <SummaryCard
          label="Total Monthly Budget"
          value={hasBudget ? formatINR(summary.monthlyBudget) : 'Not set yet'}
          icon={Wallet}
          variant="budget"
          helperText={
            budgets.length > 0
              ? `across ${budgets.length} categories`
              : budgetExperience === 'beginner'
              ? 'Beginner mode — optional'
              : 'No category limits yet'
          }
        />
        <SummaryCard
          label="Total Spent"
          value={formatINR(summary.totalExpenses)}
          icon={ArrowUpRight}
          variant="expense"
          badgeText={hasBudget ? `${formatPercent(summary.budgetUsedPercent)} used` : 'Tracked'}
          badgeTone={
            !hasBudget
              ? 'neutral'
              : summary.budgetUsedPercent > 100
              ? 'negative'
              : summary.budgetUsedPercent >= 85
              ? 'warning'
              : 'positive'
          }
        />
        <SummaryCard
          label="Remaining Budget"
          value={hasBudget ? formatINR(totalRemaining) : '—'}
          icon={AlertCircle}
          variant={
            hasBudget && (overBudgetCount > 0 || totalRemaining < 0) ? 'warning' : 'balance'
          }
          badgeText={
            !hasBudget
              ? 'Set a budget anytime'
              : overBudgetCount > 0
              ? `${overBudgetCount} over limit`
              : 'All within limit'
          }
          badgeTone={!hasBudget ? 'neutral' : overBudgetCount > 0 ? 'negative' : 'positive'}
        />
      </section>

      <section aria-label="Category budgets">
        {budgets.length > 0 ? (
          <div className="budget-grid">
            {budgets.map((budget) => (
              <div key={budget.category} className="budget-item-card">
                <div className="budget-card-top">
                  <div className="budget-category-info">
                    <div
                      className="tx-icon-box"
                      style={{ backgroundColor: budget.bg, color: budget.color }}
                    >
                      <CategoryIcon category={budget.category} size={18} />
                    </div>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 600 }}>{budget.category}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 400 }}>
                        Monthly limit: {formatINR(budget.limit)}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="budget-edit-btn"
                    onClick={() => openCategoryEditor(budget)}
                    aria-label={`Edit ${budget.category} budget`}
                  >
                    <Pencil size={13} />
                    Edit
                  </button>
                </div>

                <BudgetProgressBar {...budget} />
              </div>
            ))}
          </div>
        ) : (
          <div className="card">
            <div className="assistant-empty-box">
              <div className="summary-icon balance" style={{ width: 46, height: 46 }}>
                <Sparkles size={20} />
              </div>
              <p style={{ fontWeight: 600, fontSize: 15, color: 'var(--text-primary)' }}>
                {budgetExperience === 'beginner'
                  ? 'No category budgets required yet'
                  : 'No category budgets configured'}
              </p>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', maxWidth: 420 }}>
                {budgetExperience === 'beginner'
                  ? 'Keep recording your transactions freely. Whenever you are ready, use Budget Assistant to generate smart category limits from your spending.'
                  : 'You skipped category budgets during onboarding. Use Budget Assistant to generate starter limits or click Add Category to create one.'}
              </p>
              <button
                type="button"
                className="primary-btn"
                onClick={onOpenBudgetAssistant}
              >
                <Sparkles size={15} />
                Launch Budget Assistant
              </button>
            </div>
          </div>
        )}
      </section>

      <BudgetModal
        isOpen={modalState.isOpen}
        mode={modalState.mode}
        currentLimit={
          modalState.mode === 'category' && modalState.categoryItem
            ? modalState.categoryItem.limit
            : summary.monthlyBudget
        }
        categoryMeta={modalState.categoryItem}
        categorySum={categoryBudgetSum}
        onSave={handleSaveBudget}
        onClose={closeModal}
      />

      <CategoryModal
        isOpen={isCategoryModalOpen}
        defaultType="expense"
        existingNames={availableCategories?.allCategories || []}
        existingIncomeNames={availableCategories?.incomeCategories || []}
        existingExpenseNames={availableCategories?.expenseCategories || []}
        onSave={async (payload) => {
          const ok = await onAddCategory(payload);
          if (ok) {
            setIsCategoryModalOpen(false);
          }
        }}
        onClose={() => setIsCategoryModalOpen(false)}
      />
    </>
  );
}
