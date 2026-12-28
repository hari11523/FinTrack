// Safe browser localStorage helpers for persisting transactions.
// Wraps storage access in try/catch so corrupted data or restricted browser
// modes never crash the app.

import {
  categoryBudgets as initialCategoryBudgets,
  transactions as initialSampleTransactions,
} from '../data/sampleData';

export const TRANSACTIONS_STORAGE_KEY = 'fintrack_transactions_v1';
export const BUDGETS_STORAGE_KEY = 'fintrack_budgets_v1';
export const CATEGORIES_STORAGE_KEY = 'fintrack_categories_v1';

// Helper to isolate localStorage data per authenticated user while keeping
// legacy guest keys untouched and never exposing guest data to signed-in accounts.
function getScopedKey(baseKey, userId) {
  if (userId) {
    return `${baseKey}:${userId}`;
  }
  return baseKey;
}

function isValidCustomCategory(item) {
  return (
    item !== null &&
    typeof item === 'object' &&
    typeof item.name === 'string' &&
    item.name.trim().length >= 2 &&
    (item.type === 'income' || item.type === 'expense') &&
    typeof item.color === 'string' &&
    item.color.trim().length > 0 &&
    typeof item.bg === 'string' &&
    item.bg.trim().length > 0
  );
}

function buildDefaultBudgets() {
  const categories = initialCategoryBudgets.map((item) => ({ ...item }));
  const monthlyLimit = categories.reduce((sum, item) => sum + item.limit, 0);
  return { monthlyLimit, categories };
}

function isValidCategoryBudget(item) {
  return (
    item !== null &&
    typeof item === 'object' &&
    typeof item.category === 'string' &&
    item.category.trim().length > 0 &&
    typeof item.limit === 'number' &&
    Number.isFinite(item.limit) &&
    item.limit > 0
  );
}

function isValidTransaction(item) {
  return (
    item !== null &&
    typeof item === 'object' &&
    typeof item.id === 'string' &&
    item.id.trim().length > 0 &&
    typeof item.title === 'string' &&
    item.title.trim().length > 0 &&
    typeof item.category === 'string' &&
    item.category.trim().length > 0 &&
    (item.type === 'income' || item.type === 'expense') &&
    typeof item.amount === 'number' &&
    Number.isFinite(item.amount) &&
    item.amount > 0 &&
    typeof item.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(item.date) &&
    typeof item.paymentMethod === 'string' &&
    item.paymentMethod.trim().length > 0
  );
}

export function loadTransactions(userId = null) {
  const storageKey = getScopedKey(TRANSACTIONS_STORAGE_KEY, userId);
  const emptyForUser = userId ? [] : initialSampleTransactions.map((tx) => ({ ...tx }));

  try {
    const raw = window.localStorage.getItem(storageKey);

    // First-time visit:
    // - Authenticated accounts start completely empty (never inherit guest/sample data).
    // - Legacy unauthenticated guest mode keeps its original sample-data behavior.
    if (raw === null) {
      return emptyForUser;
    }

    const parsed = JSON.parse(raw);

    // If the saved payload is not an array, fall back safely without crashing.
    if (!Array.isArray(parsed)) {
      console.warn('FinTrack: Saved transaction data was invalid. Using safe fallback.');
      return emptyForUser;
    }

    // Keep valid entries only. If the user deliberately deleted all items,
    // parsed is [] (raw !== null), so we preserve [] instead of overwriting.
    const valid = parsed.filter(isValidTransaction).map((tx) => ({
      ...tx,
      status: tx.status === 'Pending' ? 'Pending' : 'Completed',
    }));

    return valid;
  } catch (error) {
    console.error('FinTrack: Failed to read transactions from localStorage.', error);
    return emptyForUser;
  }
}

export function saveTransactions(transactions, userId = null) {
  const storageKey = getScopedKey(TRANSACTIONS_STORAGE_KEY, userId);
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(transactions));
    return true;
  } catch (error) {
    console.error('FinTrack: Failed to save transactions to localStorage.', error);
    return false;
  }
}

export function generateTransactionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `tx-${crypto.randomUUID()}`;
  }
  return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

// ---------- Budget Persistence (stored separately from transactions) ----------
export function loadBudgets(userId = null) {
  const storageKey = getScopedKey(BUDGETS_STORAGE_KEY, userId);
  const fallback = userId ? { monthlyLimit: null, categories: [] } : buildDefaultBudgets();

  try {
    const raw = window.localStorage.getItem(storageKey);

    // First-time visit:
    // - Authenticated accounts start with no budgets set (chosen during onboarding).
    // - Legacy guest mode uses sample defaults.
    if (raw === null) {
      return fallback;
    }

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') {
      console.warn('FinTrack: Saved budget data was invalid. Using safe fallback.');
      return fallback;
    }

    // Preserve explicit null (beginner mode / unconfigured overall budget)
    let validMonthlyLimit = fallback.monthlyLimit;
    if (parsed.monthlyLimit === null) {
      validMonthlyLimit = null;
    } else if (
      typeof parsed.monthlyLimit === 'number' &&
      Number.isFinite(parsed.monthlyLimit) &&
      parsed.monthlyLimit > 0
    ) {
      validMonthlyLimit = parsed.monthlyLimit;
    }

    // If the user explicitly skipped category budgets (categories: []), preserve []
    if (Array.isArray(parsed.categories) && parsed.categories.length === 0) {
      return {
        monthlyLimit: validMonthlyLimit,
        categories: [],
      };
    }

    // For authenticated accounts, return only valid saved budgets (never mix sample defaults).
    if (userId) {
      const validSaved = Array.isArray(parsed.categories)
        ? parsed.categories.filter(isValidCategoryBudget)
        : [];
      return {
        monthlyLimit: validMonthlyLimit,
        categories: validSaved,
      };
    }

    // Merge saved category limits with defaults AND preserve any custom categories
    // so neither default overrides nor user-created category budgets are ever lost.
    const savedMap = new Map();
    if (Array.isArray(parsed.categories)) {
      parsed.categories.filter(isValidCategoryBudget).forEach((item) => {
        savedMap.set(item.category, item.limit);
      });
    }

    const defaultNames = new Set(fallback.categories.map((item) => item.category));
    const mergedDefaults = fallback.categories.map((defaultItem) => ({
      category: defaultItem.category,
      limit: savedMap.has(defaultItem.category)
        ? savedMap.get(defaultItem.category)
        : defaultItem.limit,
    }));

    const extraCustomBudgets = [];
    savedMap.forEach((limit, category) => {
      if (!defaultNames.has(category)) {
        extraCustomBudgets.push({ category, limit });
      }
    });

    return {
      monthlyLimit: validMonthlyLimit,
      categories: [...mergedDefaults, ...extraCustomBudgets],
    };
  } catch (error) {
    console.error('FinTrack: Failed to read budgets from localStorage.', error);
    return fallback;
  }
}

export function saveBudgets(budgetConfig, userId = null) {
  const storageKey = getScopedKey(BUDGETS_STORAGE_KEY, userId);
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(budgetConfig));
    return true;
  } catch (error) {
    console.error('FinTrack: Failed to save budgets to localStorage.', error);
    return false;
  }
}

// ---------- Custom Categories Persistence ----------
export function loadCustomCategories(userId = null) {
  const storageKey = getScopedKey(CATEGORIES_STORAGE_KEY, userId);
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw === null) {
      return [];
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      console.warn('FinTrack: Saved custom categories were invalid. Ignoring.');
      return [];
    }

    // Deduplicate by lowercase name while keeping valid items only
    const seen = new Set();
    return parsed.filter(isValidCustomCategory).filter((item) => {
      const key = item.name.trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).map((item) => ({
      name: item.name.trim(),
      type: item.type,
      color: item.color,
      bg: item.bg,
    }));
  } catch (error) {
    console.error('FinTrack: Failed to read custom categories from localStorage.', error);
    return [];
  }
}

export function saveCustomCategories(customCategories, userId = null) {
  const storageKey = getScopedKey(CATEGORIES_STORAGE_KEY, userId);
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(customCategories));
    return true;
  } catch (error) {
    console.error('FinTrack: Failed to save custom categories to localStorage.', error);
    return false;
  }
}
