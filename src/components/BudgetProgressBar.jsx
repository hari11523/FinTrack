import { formatINR, formatPercent } from '../utils/formatters';

const STATUS_LABELS = {
  'on-track': { text: 'On Track', badgeTone: 'positive' },
  warning: { text: 'Near Limit', badgeTone: 'warning' },
  over: { text: 'Over Budget', badgeTone: 'negative' },
};

// Reusable budget progress indicator used on both Dashboard (compact) and Budgets page.
export default function BudgetProgressBar({ category, spent, limit, percentUsed, status }) {
  const cappedWidth = Math.min(percentUsed, 100);
  const statusInfo = STATUS_LABELS[status] || STATUS_LABELS['on-track'];
  const remaining = limit - spent;

  return (
    <div className="budget-item">
      <div className="budget-item-header">
        <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{category}</span>
        <span className="budget-numbers tabular">
          <strong>{formatINR(spent)}</strong> / {formatINR(limit)}
        </span>
      </div>

      <div
        className="progress-track"
        role="progressbar"
        aria-valuenow={Math.round(percentUsed)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${category} budget usage`}
      >
        <div
          className={`progress-fill ${status}`}
          style={{ width: `${cappedWidth}%` }}
        />
      </div>

      <div className="budget-item-footer">
        <span className={`trend-badge ${statusInfo.badgeTone}`}>{statusInfo.text}</span>
        <span className="tabular">
          {remaining >= 0
            ? `${formatINR(remaining)} left (${formatPercent(percentUsed)})`
            : `${formatINR(Math.abs(remaining))} over (${formatPercent(percentUsed)})`}
        </span>
      </div>
    </div>
  );
}
