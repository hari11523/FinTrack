import { useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
  AlertTriangle,
  CheckCircle2,
  Plus,
  BarChart3,
} from 'lucide-react';
import SummaryCard from '../components/SummaryCard';
import CategoryBreakdownChart from '../components/CategoryBreakdownChart';
import SpendingChart from '../components/SpendingChart';
import TransactionModal from '../components/TransactionModal';
import { calculateAnalyticsAverages } from '../utils/finance';
import { formatMonthYear } from '../utils/dateUtils';
import { formatCompactINR, formatINR, formatPercent } from '../utils/formatters';

function SavingsTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  const savings = payload[0].value;

  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">{point.month}</div>
      <div className="chart-tooltip-row">
        <span className="chart-tooltip-name">
          <span className="tooltip-dot" style={{ backgroundColor: '#0f766e' }} />
          Net Savings
        </span>
        <strong className="tabular">{formatINR(savings)}</strong>
      </div>
    </div>
  );
}

function ChartEmptyState({ message, onAddTransaction }) {
  return (
    <div className="analytics-empty-chart">
      <div className="summary-icon balance" style={{ width: 44, height: 44 }}>
        <BarChart3 size={20} />
      </div>
      <p className="analytics-empty-title">No data to display yet</p>
      <p className="analytics-empty-text">{message}</p>
      <button type="button" className="primary-btn" onClick={onAddTransaction}>
        <Plus size={15} />
        Add Transaction
      </button>
    </div>
  );
}

export default function Analytics({
  summary,
  categorySpending,
  budgets,
  monthlyTrends,
  selectedMonth,
  totalTransactionsCount = 0,
  availableCategories,
  onAddTransaction,
}) {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const periodLabel = selectedMonth
    ? formatMonthYear(selectedMonth.year, selectedMonth.month)
    : 'Selected Month';

  const savingsTrend = monthlyTrends.map((m) => ({
    ...m,
    savings: m.income - m.expenses,
  }));

  const { hasHistory, activeMonthCount, avgIncome, avgExpenses, bestMonth } =
    calculateAnalyticsAverages(monthlyTrends);

  const hasCurrentMonthActivity = summary.totalIncome > 0 || summary.totalExpenses > 0;
  const hasAnyTransactions = totalTransactionsCount > 0 || hasHistory;
  const hasIncomeThisMonth = summary.totalIncome > 0;

  const topCategory = categorySpending[0];
  const overBudgetItems = budgets.filter((b) => b.status === 'over');
  const bestMonthRate =
    bestMonth && bestMonth.income > 0 ? (bestMonth.savings / bestMonth.income) * 100 : null;

  const monthRangeLabel =
    monthlyTrends.length > 1
      ? `${monthlyTrends[0].month} – ${monthlyTrends[monthlyTrends.length - 1].month}`
      : periodLabel;

  const avgHelperText =
    activeMonthCount === 1
      ? 'based on 1 active month'
      : `avg across ${activeMonthCount} active months`;

  async function handleSaveNewTransaction(entry) {
    if (!onAddTransaction) {
      setIsAddModalOpen(false);
      return;
    }
    const ok = await onAddTransaction(entry);
    if (ok) {
      setIsAddModalOpen(false);
    }
  }

  return (
    <>
      <section className="summary-grid-3" aria-label="Analytics highlights">
        <SummaryCard
          label="Avg. Monthly Income"
          value={hasHistory ? formatINR(avgIncome) : 'Not available yet'}
          icon={ArrowDownLeft}
          variant="income"
          helperText={hasHistory ? avgHelperText : 'Add transactions to calculate'}
        />
        <SummaryCard
          label="Avg. Monthly Expenses"
          value={hasHistory ? formatINR(avgExpenses) : 'Not available yet'}
          icon={ArrowUpRight}
          variant="expense"
          helperText={hasHistory ? avgHelperText : 'Add transactions to calculate'}
        />
        <SummaryCard
          label="Monthly Savings Rate"
          value={
            hasIncomeThisMonth
              ? formatPercent(summary.savingsRate)
              : 'Not available yet'
          }
          icon={TrendingUp}
          variant="balance"
          badgeText={
            hasIncomeThisMonth
              ? summary.savingsRate >= 20
                ? 'Healthy'
                : 'Monitor'
              : undefined
          }
          badgeTone={
            hasIncomeThisMonth
              ? summary.savingsRate >= 20
                ? 'positive'
                : 'warning'
              : 'neutral'
          }
          helperText={
            hasIncomeThisMonth
              ? `${formatINR(summary.remainingBalance)} saved`
              : hasCurrentMonthActivity
              ? 'Add income to calculate savings rate'
              : 'No income recorded yet'
          }
        />
      </section>

      <section className="two-col-grid">
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Monthly Net Savings Trend</h3>
              <p className="card-subtitle">
                {hasHistory
                  ? `Income minus expenses (${monthRangeLabel})`
                  : 'Track your real savings trend once transactions are added'}
              </p>
            </div>
          </div>

          {hasHistory ? (
            <div className="chart-container">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={savingsTrend} margin={{ top: 10, right: 10, left: 0, bottom: 4 }}>
                  <defs>
                    <linearGradient id="savingsGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0f766e" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#0f766e" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e6ebf1" />
                  <XAxis
                    dataKey="shortMonth"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748b', fontSize: 12 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={formatCompactINR}
                    tick={{ fill: '#64748b', fontSize: 12 }}
                    width={54}
                  />
                  <Tooltip content={<SavingsTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="savings"
                    stroke="#0f766e"
                    strokeWidth={2.5}
                    fill="url(#savingsGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <ChartEmptyState
              message="Add your first income or expense transaction to see your monthly net savings trend."
              onAddTransaction={() => setIsAddModalOpen(true)}
            />
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Income vs. Expenses Comparison</h3>
              <p className="card-subtitle">
                {hasHistory
                  ? `Monthly cash flow distribution (${monthRangeLabel})`
                  : 'Compare your real monthly income and expenses'}
              </p>
            </div>
          </div>

          {hasHistory ? (
            <SpendingChart data={monthlyTrends} />
          ) : (
            <ChartEmptyState
              message="Add transactions first so FinTrack can generate your real income vs. expenses chart."
              onAddTransaction={() => setIsAddModalOpen(true)}
            />
          )}
        </div>
      </section>

      {hasAnyTransactions && hasCurrentMonthActivity && (
        <section className="dashboard-charts-grid">
          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">Key Spending Insights</h3>
                <p className="card-subtitle">Observations from your {periodLabel} data</p>
              </div>
            </div>

            <div className="insight-list">
              {topCategory && summary.totalExpenses > 0 ? (
                <div className="insight-item">
                  <div
                    className="insight-icon"
                    style={{ background: topCategory.bg, color: topCategory.color }}
                  >
                    <TrendingUp size={18} />
                  </div>
                  <div>
                    <p className="insight-title">
                      Highest spend: {topCategory.category} ({formatINR(topCategory.amount)})
                    </p>
                    <p className="insight-desc">
                      Accounts for{' '}
                      {formatPercent((topCategory.amount / summary.totalExpenses) * 100)} of your
                      total {periodLabel} expenses.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="insight-item">
                  <div
                    className="insight-icon"
                    style={{ background: 'var(--bg-surface)', color: 'var(--text-muted)' }}
                  >
                    <TrendingUp size={18} />
                  </div>
                  <div>
                    <p className="insight-title">No expenses recorded for {periodLabel}</p>
                    <p className="insight-desc">
                      Add expense transactions to generate spending category insights.
                    </p>
                  </div>
                </div>
              )}

              {overBudgetItems.map((overBudgetItem) => (
                <div key={overBudgetItem.category} className="insight-item">
                  <div
                    className="insight-icon"
                    style={{ background: 'var(--color-expense-soft)', color: 'var(--color-expense)' }}
                  >
                    <AlertTriangle size={18} />
                  </div>
                  <div>
                    <p className="insight-title">
                      {overBudgetItem.category} exceeded its budget
                    </p>
                    <p className="insight-desc">
                      You spent {formatINR(overBudgetItem.spent)} against a limit of{' '}
                      {formatINR(overBudgetItem.limit)} ({formatPercent(overBudgetItem.percentUsed)}).
                    </p>
                  </div>
                </div>
              ))}

              {bestMonth && activeMonthCount > 1 && (
                <div className="insight-item">
                  <div
                    className="insight-icon"
                    style={{ background: 'var(--color-income-soft)', color: 'var(--color-income)' }}
                  >
                    <CheckCircle2 size={18} />
                  </div>
                  <div>
                    <p className="insight-title">
                      Strongest savings month: {bestMonth.month}
                    </p>
                    <p className="insight-desc">
                      You retained {formatINR(bestMonth.savings)}
                      {bestMonthRate !== null
                        ? ` (${formatPercent(bestMonthRate)} of monthly income).`
                        : '.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">Category Share</h3>
                <p className="card-subtitle">{periodLabel} expenses</p>
              </div>
            </div>
            <CategoryBreakdownChart
              data={categorySpending}
              totalExpenses={summary.totalExpenses}
            />
          </div>
        </section>
      )}

      {!hasCurrentMonthActivity && hasHistory && (
        <section className="card" aria-label="No activity for selected month">
          <div className="empty-state">
            <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
              No transactions recorded for {periodLabel}
            </p>
            <p style={{ marginTop: 4, marginBottom: 14 }}>
              Add income or expense transactions in {periodLabel} to view insights and category
              share for this month.
            </p>
            <button
              type="button"
              className="primary-btn"
              onClick={() => setIsAddModalOpen(true)}
            >
              <Plus size={15} />
              Add Transaction
            </button>
          </div>
        </section>
      )}

      <TransactionModal
        isOpen={isAddModalOpen}
        mode="add"
        selectedMonth={selectedMonth}
        incomeCategories={availableCategories?.incomeCategories}
        expenseCategories={availableCategories?.expenseCategories}
        onSave={handleSaveNewTransaction}
        onClose={() => setIsAddModalOpen(false)}
      />
    </>
  );
}
