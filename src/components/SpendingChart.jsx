import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { formatCompactINR, formatINR } from '../utils/formatters';

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  const fullLabel = payload[0]?.payload?.month || label;

  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-label">{fullLabel}</div>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="chart-tooltip-row">
          <span className="chart-tooltip-name">
            <span className="tooltip-dot" style={{ backgroundColor: entry.color }} />
            {entry.name}
          </span>
          <strong className="tabular">{formatINR(entry.value)}</strong>
        </div>
      ))}
    </div>
  );
}

// Monthly Income vs. Expenses comparison chart powered by Recharts
export default function SpendingChart({ data, height = 290 }) {
  return (
    <div className="chart-container" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 4 }} barGap={6}>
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
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(15, 118, 110, 0.05)' }} />
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 12, paddingTop: 10 }}
          />
          <Bar
            dataKey="income"
            name="Income"
            fill="#0f766e"
            radius={[6, 6, 0, 0]}
            maxBarSize={28}
          />
          <Bar
            dataKey="expenses"
            name="Expenses"
            fill="#f97316"
            radius={[6, 6, 0, 0]}
            maxBarSize={28}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
