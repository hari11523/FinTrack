import {
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  PiggyBank,
  ChevronRight,
  Sparkles,
  Plus,
  AlertTriangle,
} from 'lucide-react';
import SummaryCard from '../components/SummaryCard';
import SpendingChart from '../components/SpendingChart';
import CategoryBreakdownChart from '../components/CategoryBreakdownChart';
import RecentTransactions from '../components/RecentTransactions';
import BudgetProgressBar from '../components/BudgetProgressBar';
import { calculatePercentChange } from '../utils/finance';
import { formatINR, formatPercent } from '../utils/formatters';

function formatDeltaBadge(percent) {
  if (percent === null) return null;
  const sign = percent >= 0 ? '+' : '';
  return `${sign}${percent.toFixed(1)}%`;
}

export default function Dashboard({
  summary,
  categorySpending,
  recentTransactions,
  topBudgets,
  allBudgets = [],
  monthlyTrends,
  categoryMeta,
  budgetExperience = 'experienced',
  onNavigate,
  onOpenBudgetAssistant,
}) {
  const isBeginner = budgetExperience === 'beginner';
  const budgetRemaining = summary.monthlyBudget - summary.totalExpenses;
  const previousMonth = monthlyTrends[monthlyTrends.length - 2];

  const incomeDelta = calculatePercentChange(summary.totalIncome, previousMonth?.income);
  const expenseDelta = calculatePercentChange(summary.totalExpenses, previousMonth?.expenses);

  const overBudgetCount = allBudgets.filter((b) => b.status === 'over').length;
  const nearLimitCount = allBudgets.filter((b) => b.status === 'warning').length;

  return (
    <>
      {/* Personalised Banner: Beginner Welcome vs. Experienced Budget Alerts */}
      {isBeginner ? (
        <section className="welcome-banner beginner" aria-label="Beginner welcome">
          <div className="welcome-banner-content">
            <div className="welcome-banner-icon">
              <Sparkles size={20} />
            </div>
            <div>
              <h3 className="welcome-banner-title">
                Welcome to FinTrack! Start by recording your transactions.
              </h3>
              <p className="welcome-banner-text">
                No budget setup is needed right now. Log your daily income and expenses, and
                use <strong>Budget Assistant</strong> anytime to analyse your spending habits and
                suggest budgets.
              </p>
            </div>
          </div>
          <div className="welcome-banner-actions">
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
              className="primary-btn"
              onClick={() => onNavigate('transactions')}
            >
              <Plus size={15} />
              Record Transaction
            </button>
          </div>
        </section>
      ) : (
        (overBudgetCount > 0 || (summary.hasMonthlyBudget && summary.budgetUsedPercent >= 85)) && (
          <section className="welcome-banner alert" aria-label="Budget alerts">
            <div className="welcome-banner-content">
              <div className="welcome-banner-icon alert">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="welcome-banner-title">
                  {overBudgetCount > 0
                    ? `${overBudgetCount} ${
                        overBudgetCount === 1 ? 'category is' : 'categories are'
                      } over budget`
                    : `${formatPercent(summary.budgetUsedPercent)} of your monthly budget used`}
                </h3>
                <p className="welcome-banner-text">
                  {summary.hasMonthlyBudget && budgetRemaining >= 0
                    ? `You have ${formatINR(budgetRemaining)} remaining out of your ${formatINR(
                        summary.monthlyBudget
                      )} monthly budget.`
                    : summary.hasMonthlyBudget
                    ? `You have exceeded your ${formatINR(summary.monthlyBudget)} monthly budget by ${formatINR(
                        Math.abs(budgetRemaining)
                      )}.`
                    : 'Review your category spending limits on the Budgets page.'}
                  {nearLimitCount > 0 && ` (${nearLimitCount} near limit)`}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => onNavigate('budgets')}
            >
              Review Budgets
            </button>
          </section>
        )
      )}

      {/* 4 Main KPI Summary Cards */}
      <section className="summary-grid" aria-label="Financial overview">
        <SummaryCard
          label="Total Income"
          value={formatINR(summary.totalIncome)}
          icon={ArrowDownLeft}
          variant="income"
          badgeText={formatDeltaBadge(incomeDelta)}
          badgeTone={incomeDelta !== null && incomeDelta >= 0 ? 'positive' : 'negative'}
          helperText="vs last month"
        />
        <SummaryCard
          label="Total Expenses"
          value={formatINR(summary.totalExpenses)}
          icon={ArrowUpRight}
          variant="expense"
          badgeText={formatDeltaBadge(expenseDelta)}
          badgeTone={expenseDelta !== null && expenseDelta <= 0 ? 'positive' : 'negative'}
          helperText="vs last month"
        />
        <SummaryCard
          label="Remaining Balance"
          value={formatINR(summary.remainingBalance)}
          icon={PiggyBank}
          variant="balance"
          badgeText={`${formatPercent(summary.savingsRate)} saved`}
          badgeTone={summary.remainingBalance >= 0 ? 'positive' : 'negative'}
          helperText="of total income"
        />
        {summary.hasMonthlyBudget ? (
          <SummaryCard
            label="Monthly Budget"
            value={formatINR(summary.monthlyBudget)}
            icon={Wallet}
            variant="budget"
            badgeText={`${formatPercent(summary.budgetUsedPercent)} used`}
            badgeTone={
              summary.budgetUsedPercent > 100
                ? 'negative'
                : summary.budgetUsedPercent >= 85
                ? 'warning'
                : 'neutral'
            }
            helperText={
              budgetRemaining >= 0
                ? `${formatINR(budgetRemaining)} left`
                : `${formatINR(Math.abs(budgetRemaining))} over`
            }
          />
        ) : (
          <SummaryCard
            label="Monthly Budget"
            value="Not set yet"
            icon={Wallet}
            variant="budget"
            badgeText="Beginner mode"
            badgeTone="neutral"
            helperText="Set up anytime"
          />
        )}
      </section>

      {/* Spending Analytics Charts (hidden when no transactions exist for the month) */}
      {recentTransactions.length === 0 && summary.totalIncome === 0 && summary.totalExpenses === 0 ? (
        <section className="card" aria-label="Empty dashboard state">
          <div className="assistant-empty-box">
            <div className="summary-icon balance" style={{ width: 48, height: 48 }}>
              <Wallet size={22} />
            </div>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>
              No transactions recorded for this month yet
            </h3>
            <p style={{ fontSize: 13.5, color: 'var(--text-muted)', maxWidth: 420 }}>
              Add your first income or expense transaction to see your cash flow chart, category
              breakdown, and recent activity.
            </p>
            <button
              type="button"
              className="primary-btn"
              onClick={() => onNavigate('transactions')}
            >
              <Plus size={15} />
              Add Transaction
            </button>
          </div>
        </section>
      ) : (
        <section className="dashboard-charts-grid" aria-label="Spending analytics charts">
          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">Income vs. Expenses</h3>
                <p className="card-subtitle">6-month cash flow comparison (Jul – Dec 2026)</p>
              </div>
              <button
                type="button"
                className="link-btn"
                onClick={() => onNavigate('analytics')}
              >
                Analytics
                <ChevronRight size={15} />
              </button>
            </div>
            <SpendingChart data={monthlyTrends} />
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">Spending by Category</h3>
                <p className="card-subtitle">Breakdown of monthly expenses</p>
              </div>
            </div>
            <CategoryBreakdownChart
              data={categorySpending}
              totalExpenses={summary.totalExpenses}
            />
          </div>
        </section>
      )}

      {/* Recent Transactions & Budget Snapshot / Budget Assistant */}
      <section className="dashboard-bottom-grid">
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Recent Transactions</h3>
              <p className="card-subtitle">Your latest income and expense activity</p>
            </div>
            <button
              type="button"
              className="link-btn"
              onClick={() => onNavigate('transactions')}
            >
              View all
              <ChevronRight size={15} />
            </button>
          </div>
          <RecentTransactions items={recentTransactions} categoryMeta={categoryMeta} />
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">
                {topBudgets.length > 0 ? 'Budget Snapshot' : 'Budget Assistant'}
              </h3>
              <p className="card-subtitle">
                {topBudgets.length > 0
                  ? 'Top spending limits this month'
                  : 'Get personalised budget suggestions when you are ready'}
              </p>
            </div>
            <button
              type="button"
              className="link-btn"
              onClick={() => onNavigate('budgets')}
            >
              {topBudgets.length > 0 ? 'Manage' : 'Budgets'}
              <ChevronRight size={15} />
            </button>
          </div>

          {topBudgets.length > 0 ? (
            <div className="budget-list">
              {topBudgets.map((budget) => (
                <BudgetProgressBar key={budget.category} {...budget} />
              ))}
            </div>
          ) : (
            <div className="assistant-empty-box">
              <div className="summary-icon balance" style={{ width: 44, height: 44 }}>
                <Sparkles size={20} />
              </div>
              <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                {isBeginner
                  ? 'Ready to build your first budget?'
                  : 'No category budgets configured yet'}
              </p>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', maxWidth: 280 }}>
                {isBeginner
                  ? 'FinTrack can analyse your recorded expenses and suggest realistic category limits for you.'
                  : 'You skipped category budgets during setup. Let Budget Assistant suggest them or add them on Budgets.'}
              </p>
              <button
                type="button"
                className="primary-btn"
                onClick={onOpenBudgetAssistant}
              >
                <Sparkles size={15} />
                Open Budget Assistant
              </button>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
