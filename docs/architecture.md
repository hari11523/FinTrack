# FinTrack — Software Architecture (SWE BuildX 2026)

This document describes the real software architecture of **FinTrack — Personal Finance & Spending Intelligence Platform**, based directly on the project codebase.

---

## System Architecture Diagram

```mermaid
flowchart TD
    User["User (Desktop / Tablet / Mobile Browser)"]

    subgraph Hosting["Deployment Layer (Vercel)"]
        Vercel["Vercel CDN & SPA Hosting (vercel.json rewrites)"]
    end

    subgraph Frontend["Frontend Layer (React 19 + Vite 8)"]
        Main["src/main.jsx (App Entry)"]
        AuthUI["src/components/AuthPage.jsx (Login, Signup, Reset Password)"]
        AppShell["src/App.jsx (Auth Gate & FinTrackWorkspace)"]

        subgraph Pages["Application Pages (src/pages/)"]
            Dashboard["Dashboard.jsx"]
            Transactions["Transactions.jsx"]
            Budgets["Budgets.jsx"]
            Analytics["Analytics.jsx"]
            Reports["Reports.jsx"]
        end

        subgraph SharedUI["Reusable Components & Modals (src/components/)"]
            Nav["Sidebar.jsx & Header.jsx (Month/Year Selector)"]
            Charts["SpendingChart.jsx & CategoryBreakdownChart.jsx (Recharts)"]
            Modals["TransactionModal, BudgetModal, CategoryModal, BudgetAssistantModal, SettingsModal"]
            UX["OnboardingFlow, ProductTour, ConfirmDialog, ToastContainer"]
        end

        subgraph Utils["Client Utilities (src/utils/)"]
            Calc["finance.js (Totals, Budgets, Real Trends, Suggestions)"]
            Helpers["dateUtils.js, formatters.js, exportData.js (UTF-8 CSV)"]
            LocalHelpers["storage.js & preferences.js"]
        end
    end

    subgraph BrowserStore["Browser Storage (User-Scoped)"]
        LS["localStorage (Selected Month, Migration Flag & Legacy Backups)"]
    end

    subgraph AuthClient["Auth & Client Integration Layer"]
        AuthCtx["src/context/AuthContext.jsx (Session, onAuthStateChange, Recovery)"]
        SupaLib["src/lib/supabase.js (Supabase Client — Implicit Flow)"]
    end

    subgraph Services["Service Layer (src/services/)"]
        FinSvc["financeService.js (Parallel Loader, CRUD, Idempotent Upserts)"]
        MigSvc["migrationService.js (Resumable & Verified One-Time Migration)"]
    end

    subgraph Supabase["Supabase Cloud Backend"]
        SupaAuth["Supabase Auth (Email/Password, JWT & Recovery Emails)"]

        subgraph Security["Two-Layer Database Security"]
            Grants["Layer 1: PostgreSQL GRANTs (CRUD only for authenticated; anon revoked)"]
            RLS["Layer 2: Row Level Security (20 Policies — auth.uid() = user_id)"]
        end

        subgraph DB["PostgreSQL Database (public schema)"]
            T1[("transactions")]
            T2[("monthly_budgets")]
            T3[("category_budgets")]
            T4[("custom_categories")]
            T5[("user_preferences")]
        end
    end

    User --> Vercel
    Vercel --> Main
    Main --> AuthCtx
    AuthCtx --> AppShell
    AppShell -->|"Unauthenticated / Recovery"| AuthUI
    AppShell -->|"Authenticated (key = user.id)"| Pages
    AppShell --> SharedUI
    Pages --> SharedUI
    Pages --> Utils
    SharedUI --> Utils

    AuthUI --> AuthCtx
    AuthCtx --> SupaLib
    SupaLib --> SupaAuth

    AppShell --> FinSvc
    AppShell --> MigSvc
    MigSvc --> FinSvc
    MigSvc --> LocalHelpers
    AppShell -->|"UI Navigation State"| LS
    LocalHelpers --> LS
    FinSvc --> SupaLib

    SupaLib -->|"HTTPS + Verified JWT"| Grants
    SupaAuth -.->|"Issues JWT (auth.uid())"| RLS
    Grants --> RLS
    RLS --> T1
    RLS --> T2
    RLS --> T3
    RLS --> T4
    RLS --> T5
```

---

## Architecture Layers Explained

### 1. Deployment Layer (`Vercel`)
- FinTrack is built into static assets using **Vite** (`npm run build`) and hosted on **Vercel**.
- `vercel.json` rewrites SPA routes to `/index.html`, ensuring deep links and Supabase password-recovery redirects resolve cleanly inside the React app.

### 2. Frontend Layer (`React 19 + Vite 8`)
- **`src/main.jsx`** mounts the app wrapped in `AuthProvider`.
- **`src/App.jsx`** acts as the authentication gate and workspace controller (`FinTrackWorkspace`), keyed by `user.id` so switching accounts resets all React state cleanly.
- **Five focused pages (`src/pages/`):** `Dashboard`, `Transactions`, `Budgets`, `Analytics`, and `Reports`.
- **Reusable UI & Modals (`src/components/`):** Navigation (`Sidebar`, `Header` with dynamic Month & Year Selector), **Recharts** visualizations (`SpendingChart`, `CategoryBreakdownChart`), interactive modals (`TransactionModal`, `BudgetModal`, `CategoryModal`, `BudgetAssistantModal`, `SettingsModal`, `ConfirmDialog`), and guided UX (`OnboardingFlow`, `ProductTour`, `ToastContainer`).
- **Centralized client utilities (`src/utils/`):**
  - `finance.js` performs all financial calculations, real-data monthly trends, and Budget Assistant suggestions from a single source of truth.
  - `dateUtils.js` enforces dynamic system-date month boundaries and future-month restrictions.
  - `formatters.js` formats INR (`₹`) currency, compact chart ticks, dates, and percentages.
  - `exportData.js` generates RFC-4180 escaped, UTF-8 BOM CSV exports directly in the browser.

### 3. Authentication & Client Integration Layer
- **`src/lib/supabase.js`** initializes the Supabase client from build-time environment variables (`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` — no `service_role` keys are ever used in the frontend). Configured with `flowType: 'implicit'` so Supabase's default Reset Password emails work across devices and browsers.
- **`src/context/AuthContext.jsx`** manages session restoration (`getSession`), real-time auth events (`onAuthStateChange`), signup, login, logout, and cross-device password recovery (`setSession` for implicit links, `verifyOtp` for TokenHash links, and expired/invalid link error handling).

### 4. Service Layer (`src/services/`)
- **`financeService.js`** is the single data-access module communicating with Supabase:
  - Maps database `snake_case` columns to frontend `camelCase` models and parses PostgreSQL `numeric(12, 2)` values safely.
  - Hydrates all five tables in parallel using `Promise.all` (`fetchUserWorkspaceData`).
  - Uses idempotent `upsert` with stable `client_id` values on transactions so retried network requests never create duplicates.
  - Distinguishes custom categories by `(user_id, type, normalized_name)` using PostgreSQL's stored generated column `normalized_name` (omitted on write payloads).
  - Scopes overall and category budgets strictly by `budget_month` (`YYYY-MM-01`).
- **`migrationService.js`** safely migrates pre-existing user-scoped `localStorage` data (`<key>:<userId>`) to Supabase without touching unscoped guest data or deleting backups. It deduplicates records, uses `ignoreDuplicates: true` so retries never overwrite remote rows, verifies migrated records field-by-field, and tracks `'completed'` vs. `'needs-attention'` states.

### 5. Supabase Cloud Backend & Database Security
- **Supabase Auth** handles user registration, credential verification, session JWTs, and password recovery emails.
- **PostgreSQL Schema (`supabase/migrations/001_initial_schema.sql`):**
  1. `transactions` — User income/expense records (`id`, `user_id`, `client_id` unique per user, `title`, `type`, `category`, `amount`, `transaction_date`, `payment_method`, `status`, timestamps).
  2. `monthly_budgets` — Overall monthly spending limit per `(user_id, budget_month)` (nullable for beginner users).
  3. `category_budgets` — Per-category spending limit per `(user_id, budget_month, category)`.
  4. `custom_categories` — User-defined categories with generated `normalized_name` and unique `(user_id, type, normalized_name)`.
  5. `user_preferences` — Onboarding completion, budgeting experience (`beginner` / `experienced`), and product tour completion per `user_id`.
- **Two-Layer Security (`001_initial_schema.sql` + `002_revoke_excess_authenticated_privileges.sql`):**
  - **Layer 1 (`GRANT`s):** All privileges are revoked from `anon` and `public`; `authenticated` holds strictly `SELECT`, `INSERT`, `UPDATE`, and `DELETE`.
  - **Layer 2 (RLS):** Enabled on all 5 tables with **20 policies** (`SELECT`, `INSERT`, `UPDATE`, `DELETE` × 5 tables), all restricted `TO authenticated` using `(SELECT auth.uid()) = user_id` (`USING` + `WITH CHECK` on `UPDATE`).

---

## End-to-End Data Flow

1. **Access & Auth:** A user opens the Vercel-hosted app. `AuthContext` restores their Supabase session or shows `AuthPage`. Password recovery links are verified before revealing the Reset Password form, and tokens are scrubbed from the URL immediately after extraction.
2. **Hydration:** After sign-in, `FinTrackWorkspace` calls `hydrateWorkspace()`. If the user has unmigrated scoped `localStorage` data, `migrationService.js` migrates and verifies it; otherwise `financeService.js` loads all five tables from Supabase in parallel.
3. **Derivation:** `App.jsx` filters transactions by the selected month (`localStorage` UI state) and computes KPIs, charts, budget utilization, and analytics strictly from real user data via `src/utils/finance.js`.
4. **Mutations:** Adding, editing, or deleting transactions, budgets, custom categories, or preferences awaits Supabase confirmation through `financeService.js`. RLS guarantees the JWT `auth.uid()` matches `user_id` on every query. Only after confirmation does React update state and display a success toast.
