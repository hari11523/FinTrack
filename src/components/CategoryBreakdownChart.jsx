import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { formatCompactINR, formatINR, formatPercent } from '../utils/formatters';

function CategoryTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-row" style={{ gap: 12 }}>
        <span className="chart-tooltip-name">
          <span className="tooltip-dot" style={{ backgroundColor: item.color }} />
          {item.category}
        </span>
        <strong className="tabular">{formatINR(item.amount)}</strong>
      </div>
    </div>
  );
}

// Donut chart displaying spending share across expense categories
export default function CategoryBreakdownChart({ data, totalExpenses }) {
  if (!data || data.length === 0 || totalExpenses <= 0) {
    return (
      <div className="empty-state">
        <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>No expense data yet</p>
        <p style={{ marginTop: 4 }}>Add an expense transaction to see your category breakdown.</p>
      </div>
    );
  }

  return (
    <div>
      <div className="donut-wrapper">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="amount"
              nameKey="category"
              cx="50%"
              cy="50%"
              innerRadius={62}
              outerRadius={90}
              paddingAngle={2}
              stroke="none"
            >
              {data.map((entry) => (
                <Cell key={entry.category} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip content={<CategoryTooltip />} />
          </PieChart>
        </ResponsiveContainer>

        <div className="donut-center">
          <span className="donut-center-label">Total Spent</span>
          <span className="donut-center-value tabular">{formatCompactINR(totalExpenses)}</span>
        </div>
      </div>

      <div className="category-legend">
        {data.map((item) => {
          const share = totalExpenses > 0 ? (item.amount / totalExpenses) * 100 : 0;
          return (
            <div key={item.category} className="legend-row">
              <div className="legend-left">
                <span className="legend-dot" style={{ backgroundColor: item.color }} />
                <span className="legend-name">{item.category}</span>
              </div>
              <div className="legend-right tabular">
                <span className="legend-amount">{formatINR(item.amount)}</span>
                <span className="legend-percent">{formatPercent(share, 0)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
