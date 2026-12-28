// Supabase data access layer for FinTrack.
// Handles all CRUD operations, row mapping, parallel hydration, and
// retry-safe idempotent writes against PostgreSQL + RLS.
//
// NOTE: This module never uses a service_role key. All operations rely on the
// authenticated user's JWT enforced by PostgreSQL GRANTs and RLS policies.

import { getSupabaseClient } from '../lib/supabase';

// ---------- Shared Normalization & Date Helpers ----------
export function toBudgetMonth(year, monthZeroIndexed) {
  const m = String(monthZeroIndexed + 1).padStart(2, '0');
  return `${year}-${m}-01`;
}

export function assertValidBudgetMonth(budgetMonth) {
  if (typeof budgetMonth !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])-01$/.test(budgetMonth)) {
    throw new Error(
      `Invalid budget_month "${budgetMonth}". Expected YYYY-MM-01 (first day of month).`
    );
  }
  return budgetMonth;
}

export function normalizeCategoryName(name) {
  return String(name ?? '').trim().toLowerCase();
}

export function getCategoryKey(type, name) {
  return `${type}::${normalizeCategoryName(name)}`;
}

export function generateClientTransactionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `tx-${crypto.randomUUID()}`;
  }
  return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

// ---------- Row Mappers (DB snake_case <-> Frontend camelCase) ----------
export function mapTransactionFromDb(row) {
  return {
    id: row.client_id, // Preserve existing frontend ID semantics
    dbId: row.id, // PostgreSQL UUID primary key
    clientId: row.client_id,
    title: row.title,
    type: row.type,
    category: row.category,
    amount: Number(row.amount),
    date: row.transaction_date,
    paymentMethod: row.payment_method,
    status: row.status === 'Pending' ? 'Pending' : 'Completed',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapTransactionToDb(userId, tx) {
  const clientId = String(tx.clientId || tx.id || '').trim();
  if (!clientId) {
    throw new Error('Transaction is missing a stable client_id.');
  }

  const amount = Number(tx.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Transaction amount must be a valid positive number.');
  }

  return {
    user_id: userId,
    client_id: clientId,
    title: String(tx.title ?? '').trim(),
    type: tx.type,
    category: String(tx.category ?? '').trim(),
    amount: Math.round(amount * 100) / 100,
    transaction_date: tx.date,
    payment_method: tx.paymentMethod,
    status: tx.status === 'Pending' ? 'Pending' : 'Completed',
  };
}

export function mapCategoryFromDb(row) {
  return {
    id: row.id,
    name: row.name,
    normalizedName: row.normalized_name,
    type: row.type,
    color: row.color,
    bg: row.bg,
    createdAt: row.created_at,
  };
}

export function mapCategoryToDb(userId, category) {
  // Omit `normalized_name` because it is a PostgreSQL STORED generated column.
  return {
    user_id: userId,
    name: String(category.name ?? '').trim(),
    type: category.type,
    color: category.color,
    bg: category.bg,
  };
}

export function mapPreferencesFromDb(row, userId) {
  if (!row) {
    return {
      userId,
      onboardingCompleted: false,
      budgetExperience: null,
      tourCompleted: false,
      updatedAt: null,
    };
  }

  return {
    userId,
    onboardingCompleted: Boolean(row.onboarding_completed),
    budgetExperience:
      row.budget_experience === 'beginner' || row.budget_experience === 'experienced'
        ? row.budget_experience
        : null,
    tourCompleted: Boolean(row.tour_completed),
    updatedAt: row.updated_at || null,
  };
}

export function mapPreferencesToDb(userId, preferences) {
  return {
    user_id: userId,
    onboarding_completed: Boolean(preferences?.onboardingCompleted),
    budget_experience:
      preferences?.budgetExperience === 'beginner' ||
      preferences?.budgetExperience === 'experienced'
        ? preferences.budgetExperience
        : null,
    tour_completed: Boolean(preferences?.tourCompleted),
  };
}

export function buildBudgetsByMonthMap(monthlyRows = [], categoryRows = []) {
  const map = {};

  function ensureMonth(budgetMonth) {
    if (!map[budgetMonth]) {
      map[budgetMonth] = { monthlyLimit: null, categories: [] };
    }
    return map[budgetMonth];
  }

  monthlyRows.forEach((row) => {
    const entry = ensureMonth(row.budget_month);
    entry.monthlyLimit =
      row.monthly_limit === null || row.monthly_limit === undefined
        ? null
        : Number(row.monthly_limit);
  });

  categoryRows.forEach((row) => {
    const entry = ensureMonth(row.budget_month);
    entry.categories.push({
      id: row.id,
      category: row.category,
      limit: Number(row.monthly_limit),
    });
  });

  return map;
}

// ---------- Initial Parallel Data Loader ----------
export async function fetchUserWorkspaceData(userId) {
  const supabase = getSupabaseClient();

  const [prefsRes, catsRes, txRes, monthlyRes, catBudgetRes] = await Promise.all([
    supabase
      .from('user_preferences')
      .select('user_id, onboarding_completed, budget_experience, tour_completed, updated_at')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('custom_categories')
      .select('id, name, normalized_name, type, color, bg, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: true }),
    supabase
      .from('transactions')
      .select(
        'id, client_id, title, type, category, amount, transaction_date, payment_method, status, created_at, updated_at'
      )
      .eq('user_id', userId)
      .order('transaction_date', { ascending: false }),
    supabase
      .from('monthly_budgets')
      .select('budget_month, monthly_limit, updated_at')
      .eq('user_id', userId),
    supabase
      .from('category_budgets')
      .select('id, budget_month, category, monthly_limit, updated_at')
      .eq('user_id', userId),
  ]);

  if (prefsRes.error) throw prefsRes.error;
  if (catsRes.error) throw catsRes.error;
  if (txRes.error) throw txRes.error;
  if (monthlyRes.error) throw monthlyRes.error;
  if (catBudgetRes.error) throw catBudgetRes.error;

  const hasRemoteData = Boolean(
    prefsRes.data ||
      (catsRes.data && catsRes.data.length > 0) ||
      (txRes.data && txRes.data.length > 0) ||
      (monthlyRes.data && monthlyRes.data.length > 0) ||
      (catBudgetRes.data && catBudgetRes.data.length > 0)
  );

  return {
    preferences: mapPreferencesFromDb(prefsRes.data, userId),
    preferencesExist: Boolean(prefsRes.data),
    customCategories: (catsRes.data || []).map(mapCategoryFromDb),
    transactions: (txRes.data || []).map(mapTransactionFromDb),
    budgetsByMonth: buildBudgetsByMonthMap(monthlyRes.data || [], catBudgetRes.data || []),
    hasRemoteData,
  };
}

// ---------- Transactions CRUD (Idempotent via client_id) ----------
export async function upsertTransaction(userId, tx) {
  const supabase = getSupabaseClient();
  const payload = mapTransactionToDb(userId, tx);

  const { data: inserted, error } = await supabase
    .from('transactions')
    .upsert(payload, { onConflict: 'user_id,client_id', ignoreDuplicates: true })
    .select(
      'id, client_id, title, type, category, amount, transaction_date, payment_method, status, created_at, updated_at'
    )
    .maybeSingle();

  if (error) throw error;

  // On conflict (retry of an already-saved request), PostgREST returns null
  // with ignoreDuplicates: true. Fetch the existing row instead of assuming insert.
  if (inserted) {
    return mapTransactionFromDb(inserted);
  }

  const { data: existing, error: fetchError } = await supabase
    .from('transactions')
    .select(
      'id, client_id, title, type, category, amount, transaction_date, payment_method, status, created_at, updated_at'
    )
    .eq('user_id', userId)
    .eq('client_id', payload.client_id)
    .single();

  if (fetchError) throw fetchError;
  return mapTransactionFromDb(existing);
}

export async function upsertTransactionsBatch(userId, txList, batchSize = 100) {
  const supabase = getSupabaseClient();
  const resultMap = new Map();

  // Deduplicate by client_id before batching (first entry wins, matching ignoreDuplicates: true)
  const dedupedMap = new Map();
  txList.forEach((tx) => {
    const payload = mapTransactionToDb(userId, tx);
    if (!dedupedMap.has(payload.client_id)) {
      dedupedMap.set(payload.client_id, payload);
    }
  });
  const uniquePayloads = Array.from(dedupedMap.values());

  for (let i = 0; i < uniquePayloads.length; i += batchSize) {
    const payloads = uniquePayloads.slice(i, i + batchSize);

    const { data: inserted, error } = await supabase
      .from('transactions')
      .upsert(payloads, { onConflict: 'user_id,client_id', ignoreDuplicates: true })
      .select(
        'id, client_id, title, type, category, amount, transaction_date, payment_method, status, created_at, updated_at'
      );

    if (error) throw error;

    (inserted || []).forEach((row) => {
      const mapped = mapTransactionFromDb(row);
      resultMap.set(mapped.clientId, mapped);
    });

    const missingClientIds = payloads
      .map((p) => p.client_id)
      .filter((cid) => !resultMap.has(cid));

    if (missingClientIds.length > 0) {
      const { data: existingRows, error: fetchError } = await supabase
        .from('transactions')
        .select(
          'id, client_id, title, type, category, amount, transaction_date, payment_method, status, created_at, updated_at'
        )
        .eq('user_id', userId)
        .in('client_id', missingClientIds);

      if (fetchError) throw fetchError;

      (existingRows || []).forEach((row) => {
        const mapped = mapTransactionFromDb(row);
        resultMap.set(mapped.clientId, mapped);
      });
    }
  }

  return Array.from(resultMap.values());
}

export async function updateTransaction(userId, tx) {
  const supabase = getSupabaseClient();
  const payload = mapTransactionToDb(userId, tx);

  let query = supabase
    .from('transactions')
    .update({
      title: payload.title,
      type: payload.type,
      category: payload.category,
      amount: payload.amount,
      transaction_date: payload.transaction_date,
      payment_method: payload.payment_method,
      status: payload.status,
    })
    .eq('user_id', userId);

  if (tx.dbId) {
    query = query.eq('id', tx.dbId);
  } else {
    query = query.eq('client_id', payload.client_id);
  }

  const { data, error } = await query
    .select(
      'id, client_id, title, type, category, amount, transaction_date, payment_method, status, created_at, updated_at'
    )
    .single();

  if (error) throw error;
  return mapTransactionFromDb(data);
}

export async function deleteTransaction(userId, { dbId, clientId }) {
  const supabase = getSupabaseClient();

  let query = supabase.from('transactions').delete().eq('user_id', userId);
  if (dbId) {
    query = query.eq('id', dbId);
  } else if (clientId) {
    query = query.eq('client_id', clientId);
  } else {
    throw new Error('Cannot delete transaction without dbId or clientId.');
  }

  const { error } = await query;
  if (error) throw error;
  return true;
}

// ---------- Custom Categories (Type + Normalized Name Aware) ----------
export async function upsertCustomCategory(userId, category) {
  const supabase = getSupabaseClient();
  const payload = mapCategoryToDb(userId, category);
  const normName = normalizeCategoryName(payload.name);

  const { data: inserted, error } = await supabase
    .from('custom_categories')
    .upsert(payload, {
      onConflict: 'user_id,type,normalized_name',
      ignoreDuplicates: true,
    })
    .select('id, name, normalized_name, type, color, bg, created_at')
    .maybeSingle();

  if (error) throw error;

  if (inserted) {
    return mapCategoryFromDb(inserted);
  }

  // Filter by user_id, type AND normalized_name so Income/Expense with same name never collide
  const { data: existing, error: fetchError } = await supabase
    .from('custom_categories')
    .select('id, name, normalized_name, type, color, bg, created_at')
    .eq('user_id', userId)
    .eq('type', payload.type)
    .eq('normalized_name', normName)
    .single();

  if (fetchError) throw fetchError;
  return mapCategoryFromDb(existing);
}

export async function upsertCustomCategoriesBatch(userId, categories = []) {
  if (!categories.length) return [];

  const supabase = getSupabaseClient();
  const deduped = new Map();

  categories.forEach((cat) => {
    const key = getCategoryKey(cat.type, cat.name);
    if (!deduped.has(key)) {
      deduped.set(key, mapCategoryToDb(userId, cat));
    }
  });

  const payloads = Array.from(deduped.values());
  const { data: inserted, error } = await supabase
    .from('custom_categories')
    .upsert(payloads, {
      onConflict: 'user_id,type,normalized_name',
      ignoreDuplicates: true,
    })
    .select('id, name, normalized_name, type, color, bg, created_at');

  if (error) throw error;

  const resultMap = new Map();
  (inserted || []).forEach((row) => {
    const mapped = mapCategoryFromDb(row);
    resultMap.set(getCategoryKey(mapped.type, mapped.normalizedName), mapped);
  });

  const missingByType = { income: [], expense: [] };
  payloads.forEach((p) => {
    const norm = normalizeCategoryName(p.name);
    if (!resultMap.has(getCategoryKey(p.type, norm))) {
      missingByType[p.type].push(norm);
    }
  });

  for (const type of ['income', 'expense']) {
    if (missingByType[type].length === 0) continue;

    const { data: existingRows, error: fetchError } = await supabase
      .from('custom_categories')
      .select('id, name, normalized_name, type, color, bg, created_at')
      .eq('user_id', userId)
      .eq('type', type)
      .in('normalized_name', missingByType[type]);

    if (fetchError) throw fetchError;

    (existingRows || []).forEach((row) => {
      const mapped = mapCategoryFromDb(row);
      resultMap.set(getCategoryKey(mapped.type, mapped.normalizedName), mapped);
    });
  }

  return Array.from(resultMap.values());
}

// ---------- Budgets (Per Month) ----------
export async function upsertMonthlyBudget(
  userId,
  budgetMonth,
  monthlyLimit,
  { ignoreDuplicates = false } = {}
) {
  assertValidBudgetMonth(budgetMonth);
  const supabase = getSupabaseClient();

  if (monthlyLimit !== null) {
    const num = Number(monthlyLimit);
    if (!Number.isFinite(num) || num <= 0) {
      throw new Error('Monthly budget must be a valid positive number or null.');
    }
  }

  const { data, error } = await supabase
    .from('monthly_budgets')
    .upsert(
      {
        user_id: userId,
        budget_month: budgetMonth,
        monthly_limit:
          monthlyLimit === null ? null : Math.round(Number(monthlyLimit) * 100) / 100,
      },
      { onConflict: 'user_id,budget_month', ignoreDuplicates }
    )
    .select('budget_month, monthly_limit, updated_at')
    .maybeSingle();

  if (error) throw error;
  if (data) {
    return {
      budgetMonth: data.budget_month,
      monthlyLimit:
        data.monthly_limit === null || data.monthly_limit === undefined
          ? null
          : Number(data.monthly_limit),
      updatedAt: data.updated_at,
    };
  }

  const { data: existing, error: fetchError } = await supabase
    .from('monthly_budgets')
    .select('budget_month, monthly_limit, updated_at')
    .eq('user_id', userId)
    .eq('budget_month', budgetMonth)
    .single();

  if (fetchError) throw fetchError;
  return {
    budgetMonth: existing.budget_month,
    monthlyLimit:
      existing.monthly_limit === null || existing.monthly_limit === undefined
        ? null
        : Number(existing.monthly_limit),
    updatedAt: existing.updated_at,
  };
}

export async function upsertCategoryBudget(userId, budgetMonth, category, monthlyLimit) {
  assertValidBudgetMonth(budgetMonth);
  const supabase = getSupabaseClient();
  const num = Number(monthlyLimit);
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error('Category budget must be a valid positive number.');
  }

  const { data, error } = await supabase
    .from('category_budgets')
    .upsert(
      {
        user_id: userId,
        budget_month: budgetMonth,
        category: String(category ?? '').trim(),
        monthly_limit: Math.round(num * 100) / 100,
      },
      { onConflict: 'user_id,budget_month,category' }
    )
    .select('id, budget_month, category, monthly_limit, updated_at')
    .single();

  if (error) throw error;
  return {
    id: data.id,
    budgetMonth: data.budget_month,
    category: data.category,
    limit: Number(data.monthly_limit),
    updatedAt: data.updated_at,
  };
}

export async function upsertCategoryBudgetsBatch(
  userId,
  budgetMonth,
  categories = [],
  { ignoreDuplicates = false } = {}
) {
  assertValidBudgetMonth(budgetMonth);
  if (!categories.length) return [];

  const supabase = getSupabaseClient();

  // Deduplicate by trimmed category name (last entry wins) to prevent PostgreSQL's
  // "ON CONFLICT DO UPDATE command cannot affect row a second time" error.
  const dedupedMap = new Map();
  categories.forEach((item) => {
    const categoryName = String(item.category ?? '').trim();
    if (!categoryName) {
      throw new Error('Category budget name cannot be empty.');
    }
    const num = Number(item.limit);
    if (!Number.isFinite(num) || num <= 0) {
      throw new Error(`Invalid budget amount for category "${categoryName}".`);
    }
    dedupedMap.set(categoryName, {
      user_id: userId,
      budget_month: budgetMonth,
      category: categoryName,
      monthly_limit: Math.round(num * 100) / 100,
    });
  });

  const payloads = Array.from(dedupedMap.values());

  const { data, error } = await supabase
    .from('category_budgets')
    .upsert(payloads, { onConflict: 'user_id,budget_month,category', ignoreDuplicates })
    .select('id, budget_month, category, monthly_limit, updated_at');

  if (error) throw error;
  if (!ignoreDuplicates) {
    return (data || []).map((row) => ({
      id: row.id,
      budgetMonth: row.budget_month,
      category: row.category,
      limit: Number(row.monthly_limit),
      updatedAt: row.updated_at,
    }));
  }

  const { data: allRows, error: fetchError } = await supabase
    .from('category_budgets')
    .select('id, budget_month, category, monthly_limit, updated_at')
    .eq('user_id', userId)
    .eq('budget_month', budgetMonth);

  if (fetchError) throw fetchError;
  return (allRows || []).map((row) => ({
    id: row.id,
    budgetMonth: row.budget_month,
    category: row.category,
    limit: Number(row.monthly_limit),
    updatedAt: row.updated_at,
  }));
}

// ---------- User Preferences ----------
export async function upsertUserPreferences(
  userId,
  preferences,
  { ignoreDuplicates = false } = {}
) {
  const supabase = getSupabaseClient();
  const payload = mapPreferencesToDb(userId, preferences);

  const { data, error } = await supabase
    .from('user_preferences')
    .upsert(payload, { onConflict: 'user_id', ignoreDuplicates })
    .select('user_id, onboarding_completed, budget_experience, tour_completed, updated_at')
    .maybeSingle();

  if (error) throw error;
  if (data) {
    return mapPreferencesFromDb(data, userId);
  }

  const { data: existing, error: fetchError } = await supabase
    .from('user_preferences')
    .select('user_id, onboarding_completed, budget_experience, tour_completed, updated_at')
    .eq('user_id', userId)
    .single();

  if (fetchError) throw fetchError;
  return mapPreferencesFromDb(existing, userId);
}
