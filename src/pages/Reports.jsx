import { Printer, ArrowDownLeft, ArrowUpRight, PiggyBank, FileSpreadsheet } from 'lucide-react';
import SummaryCard from '../components/SummaryCard';
import { formatMonthYear } from '../utils/dateUtils';
import { formatINR, formatPercent } from '../utils/formatters';

export default function Reports({
  summary,
  budgets,
  monthlyTrends,
  selectedMonth,
  transactionCount = 0,
  onExportCsvMonth,
  onExportCsvAll,
}) {
  const periodLabel = selectedMonth
    ? formatMonthYear(selectedMonth.year, selectedMonth.month)
    : 'Current Period';

  function handlePrint() {
    window.print();
  }

  return (
    <>
      <div className="report-toolbar">
        <div>
          <h3 className="card-title">Financial Statement — {periodLabel}</h3>
          <p className="card-subtitle">
            Summary report generated live from your FinTrack transactions
          </p>
        </div>
        <div className="report-actions">
          <button type="button" className="secondary-btn" onClick={onExportCsvMonth}>
            <FileSpreadsheet size={15} />
            Export CSV
          </button>
          <button type="button" className="secondary-btn" onClick={onExportCsvAll}>
            <FileSpreadsheet size={15} />
            Export All
          </button>
          <button type="button" className="primary-btn" onClick={handlePrint}>
            <Printer size={16} />
            Print Report
          </button>
        </div>
      </div>

      {transactionCount === 0 ? (
        <section className="card" aria-label="Empty report state">
          <div className="empty-state">
            <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
              No transactions recorded for {periodLabel}
            </p>
            <p style={{ marginTop: 4 }}>
              Add transactions for this month to generate a monthly financial statement and
              category variance report.
            </p>
          </div>
        </section>
      ) : (
        <>
          <section className="summary-grid-3" aria-label="Report summary">
            <SummaryCard
              label="Total Income"
              value={formatINR(summary.totalIncome)}
              icon={ArrowDownLeft}
              variant="income"
              helperText={periodLabel}
            />
            <SummaryCard
              label="Total Expenses"
              value={formatINR(summary.totalExpenses)}
              icon={ArrowUpRight}
              variant="expense"
              helperText={periodLabel}
            />
            <SummaryCard
              label="Net Savings"
              value={formatINR(summary.remainingBalance)}
              icon={PiggyBank}
              variant="balance"
              badgeText={`${formatPercent(summary.savingsRate)} rate`}
              badgeTone={summary.remainingBalance >= 0 ? 'positive' : 'negative'}
            />
          </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">6-Month Cash Flow Summary</h3>
            <p className="card-subtitle">Monthly income, expenses, and net savings</p>
          </div>
        </div>

        <div className="table-scroll">
          <table className="tx-table">
            <thead>
              <tr>
                <th>Month</th>
                <th className="align-right">Income</th>
                <th className="align-right">Expenses</th>
                <th className="align-right">Net Savings</th>
                <th className="align-right">Savings Rate</th>
              </tr>
            </thead>
            <tbody>
              {monthlyTrends.map((row) => {
                const net = row.income - row.expenses;
                const rate = row.income > 0 ? (net / row.income) * 100 : 0;

                return (
                  <tr key={row.month}>
                    <td style={{ fontWeight: 600 }}>{row.month}</td>
                    <td className="align-right tabular" style={{ color: 'var(--color-income)' }}>
                      {formatINR(row.income)}
                    </td>
                    <td className="align-right tabular">{formatINR(row.expenses)}</td>
                    <td className="align-right tabular" style={{ fontWeight: 600 }}>
                      {formatINR(net)}
                    </td>
                    <td className="align-right tabular">{formatPercent(rate)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Category Budget Variance Report</h3>
            <p className="card-subtitle">Comparing budgeted limits vs. actual December spending</p>
          </div>
        </div>

        <div className="table-scroll">
          {budgets.length > 0 || summary.hasMonthlyBudget ? (
            <table className="tx-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th className="align-right">Budget Limit</th>
                  <th className="align-right">Actual Spent</th>
                  <th className="align-right">Variance</th>
                  <th className="align-right">Share of Spend</th>
                </tr>
              </thead>
              <tbody>
                {budgets.map((item) => {
                  const share =
                    summary.totalExpenses > 0 ? (item.spent / summary.totalExpenses) * 100 : 0;
                  const isOver = item.remaining < 0;

                  return (
                    <tr key={item.category}>
                      <td style={{ fontWeight: 600 }}>{item.category}</td>
                      <td className="align-right tabular">{formatINR(item.limit)}</td>
                      <td className="align-right tabular">{formatINR(item.spent)}</td>
                      <td
                        className="align-right tabular"
                        style={{
                          fontWeight: 600,
                          color: isOver ? 'var(--color-expense)' : 'var(--color-income)',
                        }}
                      >
                        {isOver
                          ? `-${formatINR(Math.abs(item.remaining))}`
                          : `+${formatINR(item.remaining)}`}
                      </td>
                      <td className="align-right tabular">{formatPercent(share)}</td>
                    </tr>
                  );
                })}
              </tbody>
              {summary.hasMonthlyBudget && (
                <tfoot>
                  <tr className="table-total-row">
                    <td>Overall Monthly Budget</td>
                    <td className="align-right tabular">{formatINR(summary.monthlyBudget)}</td>
                    <td className="align-right tabular">{formatINR(summary.totalExpenses)}</td>
                    <td
                      className="align-right tabular"
                      style={{
                        color:
                          summary.monthlyBudget - summary.totalExpenses < 0
                            ? 'var(--color-expense)'
                            : 'var(--color-income)',
                      }}
                    >
                      {summary.monthlyBudget - summary.totalExpenses < 0
                        ? `-${formatINR(Math.abs(summary.monthlyBudget - summary.totalExpenses))}`
                        : `+${formatINR(summary.monthlyBudget - summary.totalExpenses)}`}
                    </td>
                    <td className="align-right tabular">
                      {formatPercent(summary.budgetUsedPercent)} used
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          ) : (
            <div className="empty-state">
              <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                No budget targets configured yet
              </p>
              <p style={{ marginTop: 4 }}>
                Set a monthly budget on the Budgets page or use Budget Assistant to view variance.
              </p>
            </div>
          )}
        </div>
      </section>
        </>
      )}
    </>
  );
}
