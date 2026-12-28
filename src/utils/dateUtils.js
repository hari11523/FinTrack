// Dynamic date and month utilities for FinTrack.
// Uses the actual system date (never hardcoded) and enforces month boundaries.

export const SELECTED_MONTH_STORAGE_KEY = 'fintrack_selected_month_v1';

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function getCurrentYearMonth() {
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth(), // 0-indexed (0 = Jan, 11 = Dec)
  };
}

export function isFutureMonth(year, month) {
  const current = getCurrentYearMonth();
  return year > current.year || (year === current.year && month > current.month);
}

export function isCurrentMonth(year, month) {
  const current = getCurrentYearMonth();
  return year === current.year && month === current.month;
}

export function formatMonthYear(year, month) {
  return `${MONTH_NAMES[month] || ''} ${year}`.trim();
}

function pad2(num) {
  return String(num).padStart(2, '0');
}

export function getMonthBounds(year, month) {
  const lastDay = new Date(year, month + 1, 0).getDate();
  const monthStr = pad2(month + 1);
  return {
    minDate: `${year}-${monthStr}-01`,
    maxDate: `${year}-${monthStr}-${pad2(lastDay)}`,
  };
}

export function getDefaultDateForMonth(year, month) {
  const { minDate, maxDate } = getMonthBounds(year, month);
  if (isCurrentMonth(year, month)) {
    const now = new Date();
    const today = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    if (today >= minDate && today <= maxDate) {
      return today;
    }
  }
  return minDate;
}

export function isDateInMonth(dateString, year, month) {
  if (typeof dateString !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    return false;
  }

  const [yStr, mStr, dStr] = dateString.split('-');
  const y = Number(yStr);
  const m = Number(mStr) - 1;
  const d = Number(dStr);

  const parsed = new Date(y, m, d);
  if (
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m ||
    parsed.getDate() !== d
  ) {
    return false;
  }

  return y === year && m === month;
}

export function filterTransactionsByMonth(transactions, year, month) {
  return transactions.filter((tx) => isDateInMonth(tx.date, year, month));
}

export function stepMonth(year, month, delta) {
  const date = new Date(year, month + delta, 1);
  return {
    year: date.getFullYear(),
    month: date.getMonth(),
  };
}

export function loadSelectedMonth(userId = null) {
  const storageKey = userId ? `${SELECTED_MONTH_STORAGE_KEY}:${userId}` : SELECTED_MONTH_STORAGE_KEY;
  const fallback = getCurrentYearMonth();
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return fallback;

    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed.year !== 'number' ||
      typeof parsed.month !== 'number' ||
      parsed.month < 0 ||
      parsed.month > 11
    ) {
      return fallback;
    }

    if (isFutureMonth(parsed.year, parsed.month)) {
      return fallback;
    }

    return { year: parsed.year, month: parsed.month };
  } catch {
    return fallback;
  }
}

export function saveSelectedMonth(selectedMonth, userId = null) {
  const storageKey = userId ? `${SELECTED_MONTH_STORAGE_KEY}:${userId}` : SELECTED_MONTH_STORAGE_KEY;
  try {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify(selectedMonth)
    );
    return true;
  } catch {
    return false;
  }
}
