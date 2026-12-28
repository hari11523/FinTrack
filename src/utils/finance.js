// Pure financial calculation functions.
// Having all math in one place avoids duplicating calculations across pages
// and keeps every card, chart, and table in sync with the latest transactions,
// budgets, and custom categories.

import { CATEGORY_META, categoryBudgets } from '../data/sampleData';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const INCOME_CATEGORIES = ['Salary', 'Freelance', 'Investment', 'Reimbursement'];

export const EXPENSE_CATEGORIES = [
  'Housing',
  'Food & Dining',
  'Shopping',
  'Transport',
  'Utilities',
  'Entertainment',
  'Healthcare',
];

export const PAYMENT_METHODS = ['UPI', 'Bank Transfer', 'Credit Card', 'Debit Card', 'Cash'];

// Curated palette for custom categories (high contrast with matching soft backgrounds)
export const CUSTOM_CATEGORY_COLORS = [
  { label: 'Emerald', color: '#059669', bg: '#ecfdf5' },
  { label: 'Teal', color: '#0d9488', bg: '#f0fdfa' },
  { label: 'Blue', color: '#2563eb', bg: '#eff6ff' },
  { label: 'Indigo', color: '#4f46e5', bg: '#eef2ff' },
  { label: 'Purple', color: '#7c3aed', bg: '#f5f3ff' },
  { label: 'Rose', color: '#e11d48', bg: '#fff1f2' },
  { label: 'Amber', color: '#d97706', bg: '#fffbeb' },
  { label: 'Slate', color: '#475569', bg: '#f1f5f9' },
];

export const DEFAULT_CUSTOM_EXPENSE_BUDGET = 5000;

export function buildCategoryMeta(customCategories = []) {
  const merged = { ...CATEGORY_META };

  customCategories.forEach((cat) => {
    merged[cat.name] = {
      color: cat.color,
      bg: cat.bg,
      type: cat.type,
      isCustom: true,
    };
  });

  return merged;
}

export function getAvailableCategories(customCategories = []) {
  const incomeNames = [...INCOME_CATEGORIES];
  const expenseNames = [...EXPENSE_CATEGORIES];

  customCategories.forEach((cat) => {
    if (cat.type === 'income' && !incomeNames.includes(cat.name)) {
      incomeNames.push(cat.name);
    } else if (cat.type === 'expense' && !expenseNames.includes(cat.name)) {
      expenseNames.push(cat.name);
    }
  });

  return {
    incomeCategories: incomeNames,
    expenseCategories: expenseNames,
    allCategories: [...incomeNames, ...expenseNames],
  };
}

export function sortTransactions(list) {
  return [...list].sort((a, b) => {
    const dateDiff = b.date.localeCompare(a.date);
    if (dateDiff !== 0) return dateDiff;
    return String(b.id).localeCompare(String(a.id));
  });
}

export function calculateFinancialSummary(transactions, budgetConfig) {
  const totalIncome = transactions
    .filter((tx) => tx.type === 'income')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const totalExpenses = transactions
    .filter((tx) => tx.type === 'expense')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const activeCategories = Array.isArray(budgetConfig?.categories)
    ? budgetConfig.categories
    : categoryBudgets;
  const fallbackMonthlyBudget = activeCategories.reduce((sum, b) => sum + b.limit, 0);

  let monthlyBudget = null;
  if (budgetConfig?.monthlyLimit === null) {
    monthlyBudget = null;
  } else if (
    typeof budgetConfig?.monthlyLimit === 'number' &&
    Number.isFinite(budgetConfig.monthlyLimit) &&
    budgetConfig.monthlyLimit > 0
  ) {
    monthlyBudget = budgetConfig.monthlyLimit;
  } else if (fallbackMonthlyBudget > 0) {
    monthlyBudget = fallbackMonthlyBudget;
  }

  const hasMonthlyBudget = typeof monthlyBudget === 'number' && monthlyBudget > 0;
  const remainingBalance = totalIncome - totalExpenses;
  const savingsRate = totalIncome > 0 ? (remainingBalance / totalIncome) * 100 : 0;
  const budgetUsedPercent = hasMonthlyBudget ? (totalExpenses / monthlyBudget) * 100 : 0;

  return {
    totalIncome,
    totalExpenses,
    remainingBalance,
    monthlyBudget: hasMonthlyBudget ? monthlyBudget : 0,
    hasMonthlyBudget,
    savingsRate,
    budgetUsedPercent,
  };
}

export function calculateSpendingByCategory(transactions, categoryMeta = CATEGORY_META) {
  const totals = {};

  transactions
    .filter((tx) => tx.type === 'expense')
    .forEach((tx) => {
      totals[tx.category] = (totals[tx.category] || 0) + tx.amount;
    });

  return Object.entries(totals)
    .map(([category, amount]) => ({
      category,
      amount,
      color: categoryMeta[category]?.color || '#64748b',
      bg: categoryMeta[category]?.bg || '#f1f5f9',
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function calculateBudgetDetails(
  transactions,
  budgetConfig,
  customCategories = [],
  categoryMeta = CATEGORY_META
) {
  const spendingMap = {};

  transactions
    .filter((tx) => tx.type === 'expense')
    .forEach((tx) => {
      spendingMap[tx.category] = (spendingMap[tx.category] || 0) + tx.amount;
    });

  const activeCategories = [...(budgetConfig?.categories || categoryBudgets)];
  if (activeCategories.length === 0) {
    return [];
  }

  const existingBudgetNames = new Set(activeCategories.map((item) => item.category));

  // Ensure every custom expense category appears when category budgets are active
  customCategories
    .filter((cat) => cat.type === 'expense')
    .forEach((cat) => {
      if (!existingBudgetNames.has(cat.name)) {
        activeCategories.push({
          category: cat.name,
          limit: DEFAULT_CUSTOM_EXPENSE_BUDGET,
        });
        existingBudgetNames.add(cat.name);
      }
    });

  return activeCategories.map((item) => {
    const spent = spendingMap[item.category] || 0;
    const remaining = item.limit - spent;
    const percentUsed = item.limit > 0 ? (spent / item.limit) * 100 : 0;

    let status = 'on-track';
    if (percentUsed > 100) {
      status = 'over';
    } else if (percentUsed >= 85) {
      status = 'warning';
    }

    return {
      category: item.category,
      limit: item.limit,
      spent,
      remaining,
      percentUsed,
      status,
      color: categoryMeta[item.category]?.color || '#0f766e',
      bg: categoryMeta[item.category]?.bg || '#e6f4f1',
      isCustom: Boolean(categoryMeta[item.category]?.isCustom),
    };
  });
}

// Computes a real 6-month cash flow series ending at selectedMonth using ONLY
// the current user's actual transactions. Months with no activity have 0.
export function calculateMonthlyTrends(allTransactions = [], selectedMonth) {
  const refDate = selectedMonth
    ? new Date(selectedMonth.year, selectedMonth.month, 1)
    : new Date();

  const buckets = [];
  for (let offset = -5; offset <= 0; offset += 1) {
    const d = new Date(refDate.getFullYear(), refDate.getMonth() + offset, 1);
    const year = d.getFullYear();
    const month = d.getMonth();
    const key = `${year}-${String(month + 1).padStart(2, '0')}`;
    buckets.push({
      key,
      month: `${SHORT_MONTHS[month]} ${year}`,
      shortMonth: SHORT_MONTHS[month],
      fullMonth: `${FULL_MONTHS[month]} ${year}`,
      income: 0,
      expenses: 0,
      transactionCount: 0,
    });
  }

  const bucketMap = new Map(buckets.map((b) => [b.key, b]));

  allTransactions.forEach((tx) => {
    if (!tx || typeof tx.date !== 'string' || tx.date.length < 7) return;
    const key = tx.date.slice(0, 7);
    const bucket = bucketMap.get(key);
    if (!bucket) return;

    if (tx.type === 'income') {
      bucket.income += tx.amount;
      bucket.transactionCount += 1;
    } else if (tx.type === 'expense') {
      bucket.expenses += tx.amount;
      bucket.transactionCount += 1;
    }
  });

  return buckets;
}

// Calculates real averages strictly from months that have actual transactions
// so a user with 1 month of data is not artificially divided by 6.
export function calculateAnalyticsAverages(monthlyTrends = []) {
  const activeMonths = monthlyTrends.filter((m) => m.transactionCount > 0);
  if (activeMonths.length === 0) {
    return {
      hasHistory: false,
      activeMonthCount: 0,
      avgIncome: null,
      avgExpenses: null,
      bestMonth: null,
    };
  }

  const totalIncome = activeMonths.reduce((sum, m) => sum + m.income, 0);
  const totalExpenses = activeMonths.reduce((sum, m) => sum + m.expenses, 0);

  const withSavings = activeMonths.map((m) => ({
    ...m,
    savings: m.income - m.expenses,
  }));
  const bestMonth = [...withSavings].sort((a, b) => b.savings - a.savings)[0] || null;

  return {
    hasHistory: true,
    activeMonthCount: activeMonths.length,
    avgIncome: Math.round(totalIncome / activeMonths.length),
    avgExpenses: Math.round(totalExpenses / activeMonths.length),
    bestMonth,
  };
}

// Generates smart budget suggestions based on existing expense transactions
// (or starter Indian personal-finance ratios if no transactions exist yet).
export function generateBudgetSuggestions(
  transactions,
  customCategories = [],
  categoryMeta = CATEGORY_META
) {
  const { expenseCategories } = getAvailableCategories(customCategories);
  const spendingMap = {};

  transactions
    .filter((tx) => tx.type === 'expense')
    .forEach((tx) => {
      spendingMap[tx.category] = (spendingMap[tx.category] || 0) + tx.amount;
    });

  const hasSpending = Object.values(spendingMap).some((v) => v > 0);
  const defaultMap = new Map(categoryBudgets.map((b) => [b.category, b.limit]));

  const categories = expenseCategories.map((category) => {
    const spent = spendingMap[category] || 0;
    let suggestedLimit;

    if (hasSpending && spent > 0) {
      // Add a 10% buffer and round to nearest ₹500
      suggestedLimit = Math.max(1000, Math.ceil((spent * 1.1) / 500) * 500);
    } else {
      suggestedLimit = defaultMap.get(category) || DEFAULT_CUSTOM_EXPENSE_BUDGET;
    }

    return {
      category,
      spent,
      limit: suggestedLimit,
      color: categoryMeta[category]?.color || '#0f766e',
      bg: categoryMeta[category]?.bg || '#e6f4f1',
    };
  });

  const monthlyLimit = categories.reduce((sum, c) => sum + c.limit, 0);
  return { monthlyLimit, categories, basedOnTransactions: hasSpending };
}

// Calculates month-over-month percent change safely (avoids Infinity / NaN)
export function calculatePercentChange(current, previous) {
  if (!previous || previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}
