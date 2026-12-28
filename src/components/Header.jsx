import { Calendar, ChevronLeft, ChevronRight, Menu, Settings } from 'lucide-react';
import {
  MONTH_NAMES,
  getCurrentYearMonth,
  isCurrentMonth,
  isFutureMonth,
  stepMonth,
} from '../utils/dateUtils';

export default function Header({
  title,
  subtitle,
  selectedMonth,
  onChangeMonth,
  onOpenMenu,
  onOpenSettings,
}) {
  const current = getCurrentYearMonth();
  const isAtCurrentMonth =
    isCurrentMonth(selectedMonth.year, selectedMonth.month) ||
    isFutureMonth(selectedMonth.year, selectedMonth.month);

  // Build year options up to the current system year (no future years)
  const startYear = Math.min(2023, selectedMonth.year);
  const years = [];
  for (let y = startYear; y <= current.year; y += 1) {
    years.push(y);
  }

  function handlePrevMonth() {
    onChangeMonth(stepMonth(selectedMonth.year, selectedMonth.month, -1));
  }

  function handleNextMonth() {
    if (isAtCurrentMonth) return;
    const next = stepMonth(selectedMonth.year, selectedMonth.month, 1);
    if (!isFutureMonth(next.year, next.month)) {
      onChangeMonth(next);
    }
  }

  function handleSelectMonth(event) {
    const nextMonth = Number(event.target.value);
    if (!isFutureMonth(selectedMonth.year, nextMonth)) {
      onChangeMonth({ year: selectedMonth.year, month: nextMonth });
    }
  }

  function handleSelectYear(event) {
    const nextYear = Number(event.target.value);
    // If switching to current year and selected month would be in the future, clamp to current month
    const nextMonth = isFutureMonth(nextYear, selectedMonth.month)
      ? current.month
      : selectedMonth.month;
    onChangeMonth({ year: nextYear, month: nextMonth });
  }

  return (
    <header className="app-header">
      <div className="header-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
        >
          <Menu size={20} />
        </button>
        <div>
          <h2 className="header-title">{title}</h2>
          <p className="header-subtitle">{subtitle}</p>
        </div>
      </div>

      <div className="header-right">
        <span className="currency-pill">INR (₹)</span>

        <div className="period-selector" role="group" aria-label="Select month and year">
          <button
            type="button"
            className="period-nav-btn"
            onClick={handlePrevMonth}
            aria-label="Previous month"
            title="Previous month"
          >
            <ChevronLeft size={15} />
          </button>

          <Calendar size={14} className="period-cal-icon" aria-hidden="true" />

          <select
            className="period-select"
            value={selectedMonth.month}
            onChange={handleSelectMonth}
            aria-label="Select month"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option
                key={name}
                value={idx}
                disabled={isFutureMonth(selectedMonth.year, idx)}
              >
                {name}
              </option>
            ))}
          </select>

          <select
            className="period-select period-year-select"
            value={selectedMonth.year}
            onChange={handleSelectYear}
            aria-label="Select year"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="period-nav-btn"
            onClick={handleNextMonth}
            disabled={isAtCurrentMonth}
            aria-label="Next month"
            title={isAtCurrentMonth ? 'Cannot select future months' : 'Next month'}
          >
            <ChevronRight size={15} />
          </button>
        </div>

        <button
          type="button"
          className="header-icon-btn"
          onClick={onOpenSettings}
          aria-label="Settings and Help"
          title="Settings & Help"
        >
          <Settings size={17} />
        </button>
      </div>
    </header>
  );
}
