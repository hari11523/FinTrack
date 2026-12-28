// Reusable KPI card used on the Dashboard, Budgets, Analytics, and Reports pages.
// Props let the same component display different icons, values, and status badges.

export default function SummaryCard({
  label,
  value,
  icon: Icon,
  variant = 'balance',
  badgeText,
  badgeTone = 'neutral',
  helperText,
}) {
  return (
    <article className="summary-card">
      <div className="summary-card-top">
        <span className="summary-label">{label}</span>
        {Icon && (
          <div className={`summary-icon ${variant}`} aria-hidden="true">
            <Icon size={20} strokeWidth={2.1} />
          </div>
        )}
      </div>

      <div className="summary-value tabular">{value}</div>

      {(badgeText || helperText) && (
        <div className="summary-footer">
          {badgeText && <span className={`trend-badge ${badgeTone}`}>{badgeText}</span>}
          {helperText && <span>{helperText}</span>}
        </div>
      )}
    </article>
  );
}
