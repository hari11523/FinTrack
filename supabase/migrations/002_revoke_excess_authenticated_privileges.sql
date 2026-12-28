-- ============================================================================
-- FinTrack Least-Privilege Correction (Supabase / PostgreSQL)
-- File: supabase/migrations/002_revoke_excess_authenticated_privileges.sql
--
-- WHY REFERENCES, TRIGGER, AND TRUNCATE APPEARED:
--   Supabase configures `ALTER DEFAULT PRIVILEGES` on the `public` schema so
--   every newly created table automatically grants ALL privileges (SELECT,
--   INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER) to `anon`,
--   `authenticated`, and `service_role`.
--
--   Even when `REVOKE ALL ... FROM anon, public;` runs, `GRANT SELECT, INSERT,
--   UPDATE, DELETE ... TO authenticated;` does NOT remove pre-existing
--   `TRUNCATE`, `REFERENCES`, or `TRIGGER` grants that Supabase added at
--   `CREATE TABLE` time.
--
-- WHAT THIS SCRIPT DOES:
--   Explicitly revokes ALL privileges from `anon`, `public`, and
--   `authenticated`, then grants ONLY SELECT, INSERT, UPDATE, and DELETE
--   to `authenticated` on all 5 FinTrack tables.
--
-- SAFE TO REVIEW & RUN MANUALLY IN SUPABASE SQL EDITOR.
-- ============================================================================

BEGIN;

-- Explicitly strip all privileges (including TRUNCATE, REFERENCES, TRIGGER)
REVOKE ALL ON TABLE
  public.user_preferences,
  public.custom_categories,
  public.transactions,
  public.monthly_budgets,
  public.category_budgets
FROM anon, public, authenticated;

-- Re-grant strictly the 4 CRUD operations required by FinTrack
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.user_preferences,
  public.custom_categories,
  public.transactions,
  public.monthly_budgets,
  public.category_budgets
TO authenticated;

COMMIT;

-- Read-only verification query (run after COMMIT):
-- SELECT table_name, grantee, privilege_type
-- FROM information_schema.role_table_grants
-- WHERE table_schema = 'public'
--   AND table_name IN (
--     'user_preferences', 'custom_categories', 'transactions',
--     'monthly_budgets', 'category_budgets'
--   )
--   AND grantee IN ('anon', 'authenticated')
-- ORDER BY table_name, grantee, privilege_type;
