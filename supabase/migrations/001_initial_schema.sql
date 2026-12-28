-- ============================================================================
-- FinTrack Initial Database Schema Migration (Supabase / PostgreSQL)
-- File: supabase/migrations/001_initial_schema.sql
--
-- Tables:
--   1. public.user_preferences
--   2. public.custom_categories
--   3. public.transactions
--   4. public.monthly_budgets
--   5. public.category_budgets
--
-- Security:
--   - Least-privilege GRANT permissions (REVOKE ALL from anon/public)
--   - Row Level Security (RLS) enabled on all 5 tables (20 policies total)
--   - All policies restricted TO authenticated with (SELECT auth.uid()) = user_id
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- Helper trigger function to maintain updated_at timestamps automatically
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. user_preferences (1 row per authenticated user)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  onboarding_completed boolean NOT NULL DEFAULT false,
  budget_experience text CHECK (
    budget_experience IN ('beginner', 'experienced') OR budget_experience IS NULL
  ),
  tour_completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_user_preferences_updated_at ON public.user_preferences;
CREATE TRIGGER trg_user_preferences_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. custom_categories (unique per user + type + normalized_name)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.custom_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 28),
  normalized_name text GENERATED ALWAYS AS (lower(trim(name))) STORED,
  type text NOT NULL CHECK (type IN ('income', 'expense')),
  color text NOT NULL CHECK (char_length(trim(color)) > 0),
  bg text NOT NULL CHECK (char_length(trim(bg)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_custom_categories_user_type_norm_name
    UNIQUE (user_id, type, normalized_name)
);

CREATE INDEX IF NOT EXISTS idx_custom_categories_user_type
  ON public.custom_categories (user_id, type);

-- ----------------------------------------------------------------------------
-- 3. transactions (idempotent via client_id NOT NULL + UNIQUE)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_id text NOT NULL CHECK (char_length(trim(client_id)) > 0),
  title text NOT NULL CHECK (char_length(trim(title)) >= 2),
  type text NOT NULL CHECK (type IN ('income', 'expense')),
  category text NOT NULL CHECK (char_length(trim(category)) > 0),
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  transaction_date date NOT NULL,
  payment_method text NOT NULL CHECK (
    payment_method IN ('UPI', 'Bank Transfer', 'Credit Card', 'Debit Card', 'Cash')
  ),
  status text NOT NULL DEFAULT 'Completed' CHECK (
    status IN ('Completed', 'Pending')
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_transactions_user_client_id
    UNIQUE (user_id, client_id)
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_date
  ON public.transactions (user_id, transaction_date DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_user_type_date
  ON public.transactions (user_id, type, transaction_date DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_user_category
  ON public.transactions (user_id, category);

DROP TRIGGER IF EXISTS trg_transactions_updated_at ON public.transactions;
CREATE TRIGGER trg_transactions_updated_at
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. monthly_budgets (per user + month; NULL monthly_limit for beginners)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.monthly_budgets (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  budget_month date NOT NULL CHECK (
    budget_month = date_trunc('month', budget_month)::date
  ),
  monthly_limit numeric(12, 2) CHECK (
    monthly_limit IS NULL OR monthly_limit > 0
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pk_monthly_budgets PRIMARY KEY (user_id, budget_month)
);

CREATE INDEX IF NOT EXISTS idx_monthly_budgets_user_month
  ON public.monthly_budgets (user_id, budget_month DESC);

DROP TRIGGER IF EXISTS trg_monthly_budgets_updated_at ON public.monthly_budgets;
CREATE TRIGGER trg_monthly_budgets_updated_at
  BEFORE UPDATE ON public.monthly_budgets
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. category_budgets (per user + month + category)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.category_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  budget_month date NOT NULL CHECK (
    budget_month = date_trunc('month', budget_month)::date
  ),
  category text NOT NULL CHECK (char_length(trim(category)) > 0),
  monthly_limit numeric(12, 2) NOT NULL CHECK (monthly_limit > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_category_budgets_user_month_category
    UNIQUE (user_id, budget_month, category)
);

CREATE INDEX IF NOT EXISTS idx_category_budgets_user_month
  ON public.category_budgets (user_id, budget_month DESC);

DROP TRIGGER IF EXISTS trg_category_budgets_updated_at ON public.category_budgets;
CREATE TRIGGER trg_category_budgets_updated_at
  BEFORE UPDATE ON public.category_budgets
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Table-Level Permissions (Layer 1: Block anon/public, grant CRUD to authenticated)
-- ----------------------------------------------------------------------------
REVOKE ALL ON TABLE
  public.user_preferences,
  public.custom_categories,
  public.transactions,
  public.monthly_budgets,
  public.category_budgets
FROM anon, public;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.user_preferences,
  public.custom_categories,
  public.transactions,
  public.monthly_budgets,
  public.category_budgets
TO authenticated;

-- ----------------------------------------------------------------------------
-- Row Level Security (Layer 2: Strict per-user isolation across all 5 tables)
-- Total policies: 5 tables × 4 operations (SELECT, INSERT, UPDATE, DELETE) = 20
-- ----------------------------------------------------------------------------
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.category_budgets ENABLE ROW LEVEL SECURITY;

-- 1. user_preferences policies (4)
DROP POLICY IF EXISTS "user_preferences_select_own" ON public.user_preferences;
DROP POLICY IF EXISTS "user_preferences_insert_own" ON public.user_preferences;
DROP POLICY IF EXISTS "user_preferences_update_own" ON public.user_preferences;
DROP POLICY IF EXISTS "user_preferences_delete_own" ON public.user_preferences;

CREATE POLICY "user_preferences_select_own"
  ON public.user_preferences FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "user_preferences_insert_own"
  ON public.user_preferences FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "user_preferences_update_own"
  ON public.user_preferences FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "user_preferences_delete_own"
  ON public.user_preferences FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 2. custom_categories policies (4)
DROP POLICY IF EXISTS "custom_categories_select_own" ON public.custom_categories;
DROP POLICY IF EXISTS "custom_categories_insert_own" ON public.custom_categories;
DROP POLICY IF EXISTS "custom_categories_update_own" ON public.custom_categories;
DROP POLICY IF EXISTS "custom_categories_delete_own" ON public.custom_categories;

CREATE POLICY "custom_categories_select_own"
  ON public.custom_categories FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "custom_categories_insert_own"
  ON public.custom_categories FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "custom_categories_update_own"
  ON public.custom_categories FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "custom_categories_delete_own"
  ON public.custom_categories FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 3. transactions policies (4)
DROP POLICY IF EXISTS "transactions_select_own" ON public.transactions;
DROP POLICY IF EXISTS "transactions_insert_own" ON public.transactions;
DROP POLICY IF EXISTS "transactions_update_own" ON public.transactions;
DROP POLICY IF EXISTS "transactions_delete_own" ON public.transactions;

CREATE POLICY "transactions_select_own"
  ON public.transactions FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "transactions_insert_own"
  ON public.transactions FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "transactions_update_own"
  ON public.transactions FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "transactions_delete_own"
  ON public.transactions FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 4. monthly_budgets policies (4)
DROP POLICY IF EXISTS "monthly_budgets_select_own" ON public.monthly_budgets;
DROP POLICY IF EXISTS "monthly_budgets_insert_own" ON public.monthly_budgets;
DROP POLICY IF EXISTS "monthly_budgets_update_own" ON public.monthly_budgets;
DROP POLICY IF EXISTS "monthly_budgets_delete_own" ON public.monthly_budgets;

CREATE POLICY "monthly_budgets_select_own"
  ON public.monthly_budgets FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "monthly_budgets_insert_own"
  ON public.monthly_budgets FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "monthly_budgets_update_own"
  ON public.monthly_budgets FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "monthly_budgets_delete_own"
  ON public.monthly_budgets FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 5. category_budgets policies (4)
DROP POLICY IF EXISTS "category_budgets_select_own" ON public.category_budgets;
DROP POLICY IF EXISTS "category_budgets_insert_own" ON public.category_budgets;
DROP POLICY IF EXISTS "category_budgets_update_own" ON public.category_budgets;
DROP POLICY IF EXISTS "category_budgets_delete_own" ON public.category_budgets;

CREATE POLICY "category_budgets_select_own"
  ON public.category_budgets FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "category_budgets_insert_own"
  ON public.category_budgets FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "category_budgets_update_own"
  ON public.category_budgets FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "category_budgets_delete_own"
  ON public.category_budgets FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

COMMIT;
