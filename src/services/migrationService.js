// Resumable, verified one-time migration from user-scoped localStorage to Supabase.
//
// SAFETY GUARANTEES:
// - Never reads or imports unscoped legacy guest localStorage keys.
// - Never deletes or overwrites original localStorage records.
// - Never writes the completion flag until remote verification passes 100%.
// - Never invents historical budgets (only migrates into the active budgetMonth).
// - Reports malformed legacy records explicitly instead of silently dropping them.
// - Supports an optional shouldContinue() guard to abort safely on account switch.

import {
  BUDGETS_STORAGE_KEY,
  CATEGORIES_STORAGE_KEY,
  TRANSACTIONS_STORAGE_KEY,
} from '../utils/storage';
import { getPreferencesStorageKey } from '../utils/preferences';
import {
  assertValidBudgetMonth,
  fetchUserWorkspaceData,
  getCategoryKey,
  normalizeCategoryName,
  upsertCategoryBudgetsBatch,
  upsertCustomCategoriesBatch,
  upsertMonthlyBudget,
  upsertTransactionsBatch,
  upsertUserPreferences,
} from './financeService';

export const MIGRATION_FLAG_PREFIX = 'fintrack_migrated_v1';

const ALLOWED_PAYMENT_METHODS = new Set([
  'UPI',
  'Bank Transfer',
  'Credit Card',
  'Debit Card',
  'Cash',
]);

export function getMigrationFlagKey(userId) {
  return `${MIGRATION_FLAG_PREFIX}:${userId}`;
}

export function getMigrationFlagValue(userId) {
  if (!userId) return null;
  try {
    return window.localStorage.getItem(getMigrationFlagKey(userId));
  } catch {
    return null;
  }
}

export function isMigrationCompleted(userId) {
  return getMigrationFlagValue(userId) === 'completed';
}

export function markMigrationStatus(userId, status) {
  if (!userId) return false;
  try {
    window.localStorage.setItem(getMigrationFlagKey(userId), status);
    return true;
  } catch {
    return false;
  }
}

export function markMigrationCompleted(userId) {
  return markMigrationStatus(userId, 'completed');
}

export function countSkippedRecords(skippedRecords) {
  if (!skippedRecords) return 0;
  return (
    (skippedRecords.transactions?.length || 0) +
    (skippedRecords.categories?.length || 0) +
    (skippedRecords.budgets?.length || 0)
  );
}

function readJsonOrNull(storageKey) {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw === null) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// Reads ONLY authenticated user-scoped keys (never unscoped guest keys).
// Collects invalid records inside `skippedRecords` so they are reported clearly.
export function inspectScopedLocalData(userId) {
  const skippedRecords = {
    transactions: [],
    categories: [],
    budgets: [],
  };

  if (!userId) {
    return {
      hasAnyScopedData: false,
      transactions: [],
      budgets: null,
      customCategories: [],
      preferences: null,
      skippedRecords,
    };
  }

  const rawTransactions = readJsonOrNull(`${TRANSACTIONS_STORAGE_KEY}:${userId}`);
  const rawBudgets = readJsonOrNull(`${BUDGETS_STORAGE_KEY}:${userId}`);
  const rawCategories = readJsonOrNull(`${CATEGORIES_STORAGE_KEY}:${userId}`);
  const rawPreferences = readJsonOrNull(getPreferencesStorageKey(userId));

  // 1. Transactions validation (including category & paymentMethod DB CHECK constraints)
  const transactions = [];
  const seenClientIds = new Set();
  if (Array.isArray(rawTransactions)) {
    rawTransactions.forEach((tx, index) => {
      const reasons = [];
      if (!tx || typeof tx !== 'object') {
        skippedRecords.transactions.push({ index, reason: 'Entry is not an object.' });
        return;
      }
      if (typeof tx.id !== 'string' || tx.id.trim().length === 0) {
        reasons.push('missing id/client_id');
      }
      if (typeof tx.title !== 'string' || tx.title.trim().length < 2) {
        reasons.push('title must be at least 2 characters');
      }
      if (tx.type !== 'income' && tx.type !== 'expense') {
        reasons.push('invalid type');
      }
      if (typeof tx.category !== 'string' || tx.category.trim().length === 0) {
        reasons.push('missing category');
      }
      if (typeof tx.amount !== 'number' || !Number.isFinite(tx.amount) || tx.amount <= 0) {
        reasons.push('invalid amount');
      }
      if (typeof tx.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(tx.date)) {
        reasons.push('invalid date format');
      }
      if (
        typeof tx.paymentMethod !== 'string' ||
        !ALLOWED_PAYMENT_METHODS.has(tx.paymentMethod)
      ) {
        reasons.push(`unsupported paymentMethod "${tx.paymentMethod ?? ''}"`);
      }

      if (reasons.length > 0) {
        skippedRecords.transactions.push({
          index,
          id: tx.id ?? null,
          title: tx.title ?? null,
          reason: reasons.join('; '),
        });
        return;
      }

      const cleanId = tx.id.trim();
      if (seenClientIds.has(cleanId)) {
        skippedRecords.transactions.push({
          index,
          id: cleanId,
          title: tx.title.trim(),
          reason: 'duplicate client_id in localStorage',
        });
        return;
      }
      seenClientIds.add(cleanId);
      transactions.push({ ...tx, id: cleanId });
    });
  } else if (rawTransactions !== null) {
    skippedRecords.transactions.push({
      index: -1,
      reason: 'Saved transactions payload is not an array.',
    });
  }

  // 2. Custom categories validation
  const customCategories = [];
  if (Array.isArray(rawCategories)) {
    rawCategories.forEach((c, index) => {
      const reasons = [];
      if (!c || typeof c !== 'object') {
        skippedRecords.categories.push({ index, reason: 'Entry is not an object.' });
        return;
      }
      if (
        typeof c.name !== 'string' ||
        c.name.trim().length < 2 ||
        c.name.trim().length > 28
      ) {
        reasons.push('name must be 2–28 characters');
      }
      if (c.type !== 'income' && c.type !== 'expense') {
        reasons.push('invalid type');
      }
      if (typeof c.color !== 'string' || c.color.trim().length === 0) {
        reasons.push('missing color');
      }
      if (typeof c.bg !== 'string' || c.bg.trim().length === 0) {
        reasons.push('missing background color');
      }

      if (reasons.length > 0) {
        skippedRecords.categories.push({
          index,
          name: c.name ?? null,
          reason: reasons.join('; '),
        });
        return;
      }
      customCategories.push(c);
    });
  } else if (rawCategories !== null) {
    skippedRecords.categories.push({
      index: -1,
      reason: 'Saved custom categories payload is not an array.',
    });
  }

  // 3. Budgets validation
  let budgets = null;
  if (rawBudgets && typeof rawBudgets === 'object') {
    let monthlyLimit = null;
    if (rawBudgets.monthlyLimit !== null && rawBudgets.monthlyLimit !== undefined) {
      if (
        typeof rawBudgets.monthlyLimit === 'number' &&
        Number.isFinite(rawBudgets.monthlyLimit) &&
        rawBudgets.monthlyLimit > 0
      ) {
        monthlyLimit = rawBudgets.monthlyLimit;
      } else {
        skippedRecords.budgets.push({
          field: 'monthlyLimit',
          value: rawBudgets.monthlyLimit,
          reason: 'invalid overall monthlyLimit; treated as null',
        });
      }
    }

    const categories = [];
    if (Array.isArray(rawBudgets.categories)) {
      rawBudgets.categories.forEach((item, index) => {
        if (
          !item ||
          typeof item !== 'object' ||
          typeof item.category !== 'string' ||
          item.category.trim().length === 0 ||
          typeof item.limit !== 'number' ||
          !Number.isFinite(item.limit) ||
          item.limit <= 0
        ) {
          skippedRecords.budgets.push({
            index,
            category: item?.category ?? null,
            reason: 'invalid category budget entry',
          });
          return;
        }
        categories.push({
          category: item.category.trim(),
          limit: item.limit,
        });
      });
    }

    budgets = { monthlyLimit, categories };
  }

  const preferences =
    rawPreferences && typeof rawPreferences === 'object'
      ? {
          onboardingCompleted: Boolean(rawPreferences.onboardingCompleted),
          budgetExperience:
            rawPreferences.budgetExperience === 'beginner' ||
            rawPreferences.budgetExperience === 'experienced'
              ? rawPreferences.budgetExperience
              : null,
          tourCompleted: Boolean(rawPreferences.tourCompleted),
        }
      : null;

  const hasAnyScopedData = Boolean(
    transactions.length > 0 ||
      customCategories.length > 0 ||
      (budgets && (budgets.monthlyLimit !== null || budgets.categories.length > 0)) ||
      (preferences && (preferences.onboardingCompleted || preferences.tourCompleted))
  );

  return {
    hasAnyScopedData,
    transactions,
    budgets,
    customCategories,
    preferences,
    skippedRecords,
  };
}

// Distinguishes: 'completed' | 'needs-attention' | 'needs-migration' | 'new-account'
export function getMigrationState(userId) {
  const flag = getMigrationFlagValue(userId);
  if (flag === 'completed') {
    return 'completed';
  }
  if (flag === 'needs-attention') {
    return 'needs-attention';
  }
  const local = inspectScopedLocalData(userId);
  if (countSkippedRecords(local.skippedRecords) > 0) {
    return 'needs-attention';
  }
  return local.hasAnyScopedData ? 'needs-migration' : 'new-account';
}

// Deduplicates custom categories by (type + normalized_name) so Income and Expense
// categories with identical names are never merged together.
export function deduplicateCategoriesByType(categories = []) {
  const seen = new Map();
  categories.forEach((cat) => {
    const key = getCategoryKey(cat.type, cat.name);
    if (!seen.has(key)) {
      seen.set(key, {
        ...cat,
        name: cat.name.trim(),
      });
    }
  });
  return Array.from(seen.values());
}

// Field-by-field verification comparing migrated Supabase rows against local source.
export function verifyMigratedData(localData, remoteData, activeBudgetMonth) {
  assertValidBudgetMonth(activeBudgetMonth);
  const issues = [];

  // 1. Verify transactions (client_id, amount, title, type, transaction_date)
  const remoteTxByClientId = new Map(
    (remoteData.transactions || []).map((tx) => [tx.clientId, tx])
  );
  localData.transactions.forEach((localTx) => {
    const remoteTx = remoteTxByClientId.get(localTx.id);
    if (!remoteTx) {
      issues.push(`Missing transaction client_id=${localTx.id}`);
      return;
    }
    if (Math.abs(Number(remoteTx.amount) - Number(localTx.amount)) > 0.01) {
      issues.push(`Amount mismatch for transaction client_id=${localTx.id}`);
    }
    if (remoteTx.title.trim() !== localTx.title.trim()) {
      issues.push(`Title mismatch for transaction client_id=${localTx.id}`);
    }
    if (remoteTx.type !== localTx.type) {
      issues.push(`Type mismatch for transaction client_id=${localTx.id}`);
    }
    if (remoteTx.date !== localTx.date) {
      issues.push(`Date mismatch for transaction client_id=${localTx.id}`);
    }
  });

  // 2. Verify custom categories (type + normalized_name)
  const remoteCatKeys = new Set(
    (remoteData.customCategories || []).map((c) =>
      getCategoryKey(c.type, c.normalizedName || normalizeCategoryName(c.name))
    )
  );
  deduplicateCategoriesByType(localData.customCategories).forEach((cat) => {
    const key = getCategoryKey(cat.type, cat.name);
    if (!remoteCatKeys.has(key)) {
      issues.push(`Missing custom category ${key}`);
    }
  });

  // 3. Verify active-month budgets (including explicit monthly_limit === null for beginners)
  if (localData.budgets) {
    const remoteMonth = remoteData.budgetsByMonth?.[activeBudgetMonth];
    if (localData.budgets.monthlyLimit === null) {
      if (!remoteMonth) {
        issues.push(`Missing monthly_budgets row (expected null) for ${activeBudgetMonth}`);
      } else if (remoteMonth.monthlyLimit !== null) {
        issues.push(
          `Expected monthly_limit=null for beginner budget in ${activeBudgetMonth}, got ${remoteMonth.monthlyLimit}`
        );
      }
    } else if (
      !remoteMonth ||
      Math.abs(Number(remoteMonth.monthlyLimit) - Number(localData.budgets.monthlyLimit)) >
        0.01
    ) {
      issues.push(`Monthly budget mismatch for ${activeBudgetMonth}`);
    }

    if (localData.budgets.categories.length > 0) {
      const remoteCatBudgetMap = new Map(
        (remoteMonth?.categories || []).map((cb) => [cb.category, Number(cb.limit)])
      );
      localData.budgets.categories.forEach((localCb) => {
        const remoteLimit = remoteCatBudgetMap.get(localCb.category);
        if (remoteLimit === undefined || Math.abs(remoteLimit - Number(localCb.limit)) > 0.01) {
          issues.push(`Category budget mismatch for ${localCb.category} in ${activeBudgetMonth}`);
        }
      });
    }
  }

  // 4. Verify preferences (if local preferences existed)
  if (localData.preferences) {
    if (!remoteData.preferencesExist) {
      issues.push('Missing user_preferences record in Supabase');
    } else {
      const rPrefs = remoteData.preferences;
      if (
        Boolean(rPrefs.onboardingCompleted) !== Boolean(localData.preferences.onboardingCompleted) ||
        rPrefs.budgetExperience !== localData.preferences.budgetExperience ||
        Boolean(rPrefs.tourCompleted) !== Boolean(localData.preferences.tourCompleted)
      ) {
        issues.push('user_preferences mismatch');
      }
    }
  }

  return {
    verified: issues.length === 0,
    issues,
  };
}

// Runs the ordered, idempotent migration manually when invoked.
// Does NOT run automatically on import. Does NOT delete localStorage data.
// Pass { shouldContinue: () => boolean } to abort cleanly on account switch/unmount.
export async function migrateScopedLocalDataToSupabase(
  userId,
  activeBudgetMonth,
  { shouldContinue } = {}
) {
  if (!userId) {
    throw new Error('Cannot migrate data without an authenticated user ID.');
  }
  assertValidBudgetMonth(activeBudgetMonth);

  const canProceed = () => (typeof shouldContinue === 'function' ? shouldContinue() : true);

  if (isMigrationCompleted(userId)) {
    return { status: 'already-completed', verified: true, issues: [], skippedRecords: null };
  }

  const localData = inspectScopedLocalData(userId);
  if (!localData.hasAnyScopedData) {
    // Do NOT mark migration complete merely because no localStorage data exists.
    return {
      status: 'new-account',
      verified: false,
      issues: [],
      skippedRecords: localData.skippedRecords,
    };
  }

  const cancelResult = () => ({
    status: 'cancelled',
    verified: false,
    issues: ['Migration cancelled because account changed or view unmounted.'],
    skippedRecords: localData.skippedRecords,
  });

  // Step 1: Preferences (ignoreDuplicates: true so retries never overwrite remote edits)
  if (!canProceed()) return cancelResult();
  if (localData.preferences) {
    await upsertUserPreferences(userId, localData.preferences, { ignoreDuplicates: true });
  }

  // Step 2: Custom categories (type-aware dedup, ignoreDuplicates: true)
  if (!canProceed()) return cancelResult();
  const dedupedCategories = deduplicateCategoriesByType(localData.customCategories);
  if (dedupedCategories.length > 0) {
    await upsertCustomCategoriesBatch(userId, dedupedCategories);
  }

  // Step 3: Active-month overall budget (no invented historical months, non-destructive retry)
  if (!canProceed()) return cancelResult();
  if (localData.budgets) {
    await upsertMonthlyBudget(userId, activeBudgetMonth, localData.budgets.monthlyLimit, {
      ignoreDuplicates: true,
    });

    // Step 4: Active-month category budgets (non-destructive retry)
    if (!canProceed()) return cancelResult();
    if (localData.budgets.categories.length > 0) {
      await upsertCategoryBudgetsBatch(
        userId,
        activeBudgetMonth,
        localData.budgets.categories,
        { ignoreDuplicates: true }
      );
    }
  }

  // Step 5: Transactions (batched idempotent upsert via client_id, ignoreDuplicates: true)
  if (!canProceed()) return cancelResult();
  if (localData.transactions.length > 0) {
    const withClientIds = localData.transactions.map((tx) => ({
      ...tx,
      clientId: tx.id,
    }));
    await upsertTransactionsBatch(userId, withClientIds);
  }

  // Step 6: Verify everything remotely before marking status
  if (!canProceed()) return cancelResult();
  const remoteData = await fetchUserWorkspaceData(userId);
  const verification = verifyMigratedData(localData, remoteData, activeBudgetMonth);
  const skippedCount = countSkippedRecords(localData.skippedRecords);

  if (!canProceed()) return cancelResult();

  if (!verification.verified) {
    return {
      status: 'verification-failed',
      verified: false,
      issues: verification.issues,
      skippedRecords: localData.skippedRecords,
      remoteData,
    };
  }

  if (skippedCount > 0) {
    // Do NOT mark as fully completed when invalid records were skipped.
    // The user can fix those records in localStorage and retry safely later.
    markMigrationStatus(userId, 'needs-attention');
    return {
      status: 'completed-with-warnings',
      verified: true,
      issues: [
        `${skippedCount} invalid or duplicate local record(s) were skipped and kept in localStorage for review.`,
      ],
      skippedRecords: localData.skippedRecords,
      remoteData,
    };
  }

  markMigrationCompleted(userId);
  return {
    status: 'migrated',
    verified: true,
    issues: [],
    skippedRecords: localData.skippedRecords,
    remoteData,
  };
}
