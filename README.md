# FinTrack — Personal Finance & Spending Intelligence Platform

**FinTrack** is a modern, responsive personal finance and spending intelligence web application built for the **SWE BuildX 2026** hackathon. It helps students and individuals track income and expenses in **INR (`₹`)**, manage month-specific budgets, visualize real spending habits, and securely sync their data with **Supabase (PostgreSQL + Auth + Row Level Security)**.

---

## Problem Statement

Many students and first-time earners struggle to track where their money goes, set realistic monthly budgets, or understand their spending patterns. Existing tools are often overly complex, cluttered, or push misleading generic targets before users have recorded any real transactions.

**FinTrack** solves this by providing:
- A clean, beginner-friendly dashboard with **zero fabricated analytics**.
- A personalized onboarding experience (**New to Budgeting** vs. **I Know My Budget**).
- Secure per-user cloud persistence powered by **Supabase Auth & PostgreSQL RLS**.

---

## Features

- **Authentication (Supabase Auth)** — Email/password registration, login, logout, persistent sessions, password visibility toggles, and forgot/reset password recovery flow.
- **Personalized Onboarding & 5-Step Product Tour** — Tailors the experience for beginners (no forced budgets, friendly welcome banner, **Budget Assistant**) or experienced budgeters (custom monthly & category limits), with an interactive, replayable product tour.
- **Transaction Management** — Full Add, Edit, and Delete (with confirmation dialog), inline validation, duplicate-submission prevention, stable `client_id` idempotency for safe network retries, search, and type-aware category filtering.
- **Custom Categories** — Create custom Income or Expense categories with curated badge/chart colors. Type-aware uniqueness prevents duplicates within the same type while allowing identical names across Income and Expense.
- **Month-Specific Budget Management** — Separate overall monthly and per-category budgets stored by month (`YYYY-MM-01`), with live **On Track**, **Near Limit**, and **Over Budget** progress bars and a one-click **Budget Assistant**.
- **Dynamic Month & Year Navigation** — Browse historical months with automatic future-month restrictions based on the system date, and strict date-range enforcement when adding/editing transactions.
- **Real-Data Analytics & Printable Reports** — Interactive **Recharts** bar, donut, and area charts computed exclusively from the authenticated user's actual transactions, plus printable monthly cash-flow and budget variance statements.
- **CSV Export** — Export either the currently selected month or all transactions as UTF-8 BOM CSV files (preserving `₹` symbols in Excel) with RFC-4180 escaping.
- **Responsive Design & Accessibility** — Works cleanly across desktop, laptop, tablet, and mobile viewports with a slide-out navigation drawer and toast notifications.

---

## Technology Stack

- **Frontend:** React 19, JavaScript (ES Modules), Vite 8, HTML5, CSS3 (custom design tokens)
- **Charts & Icons:** Recharts, Lucide React
- **Backend / Cloud:** Supabase (`@supabase/supabase-js`) — Authentication & PostgreSQL with Row Level Security (RLS)

---

## Project Structure

```text
FinTrack/
├── index.html                        # Application entry point
├── package.json                      # Dependencies and scripts
├── vite.config.js                    # Vite + React configuration
├── .env.example                      # Safe template for Supabase env variables
├── supabase/
│   └── migrations/
│       ├── 001_initial_schema.sql    # Tables, constraints, indexes, triggers & 20 RLS policies
│       └── 002_revoke_excess_authenticated_privileges.sql
└── src/
    ├── main.jsx                      # Mounts React app wrapped in AuthProvider
    ├── App.jsx                       # Auth gate, workspace hydration, month filtering & handlers
    ├── index.css                     # Design tokens, layouts, modals, responsive & print styles
    ├── lib/
    │   └── supabase.js               # Supabase client initialization
    ├── context/
    │   └── AuthContext.jsx           # Session state, signup, login, logout & password recovery
    ├── services/
    │   ├── financeService.js         # Supabase CRUD, row mappers & idempotent upserts
    │   └── migrationService.js       # Safe, resumable user-scoped localStorage migration
    ├── utils/
    │   ├── finance.js                # Centralized financial calculations & Budget Assistant
    │   ├── dateUtils.js              # Dynamic month/year helpers & date bounds
    │   ├── formatters.js             # INR (₹), compact chart, date & percentage formatters
    │   ├── exportData.js             # UTF-8 CSV export utilities
    │   ├── preferences.js            # Per-user preferences helper
    │   └── storage.js                # Safe user-scoped localStorage helpers
    ├── components/                   # Reusable UI components & modals
    └── pages/                        # Dashboard, Transactions, Budgets, Analytics, Reports
```

---

## Local Installation

### Prerequisites
- [Node.js](https://nodejs.org/) (LTS recommended)
- A [Supabase](https://supabase.com/) project (free tier works great)

### Steps
1. **Clone the repository:**
   ```bash
   git clone <your-repo-url>
   cd FinTrack
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```
   *(On Windows PowerShell, if `npm.ps1` is blocked by execution policy, use `npm.cmd install`.)*

3. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your Supabase credentials:
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
   ```
   > **Security note:** Never commit `.env.local` or use a `service_role` / secret key in the frontend.

4. **Set up the Supabase database:**
   - Open your **Supabase Dashboard → SQL Editor → New query**.
   - Run `supabase/migrations/001_initial_schema.sql`.
   - Run `supabase/migrations/002_revoke_excess_authenticated_privileges.sql` to enforce least-privilege CRUD permissions (`SELECT`, `INSERT`, `UPDATE`, `DELETE` only) for `authenticated`.
   - Under **Authentication → URL Configuration**, set **Site URL** to `http://localhost:5173` and add `http://localhost:5173/**` to **Redirect URLs**.

5. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open **`http://localhost:5173/`** in your browser.

6. **Build for production:**
   ```bash
   npm run build
   ```

---

## Software Architecture

See [docs/architecture.md](docs/architecture.md) for the complete Mermaid system architecture diagram, layer-by-layer breakdown, Supabase Row Level Security (RLS) design, and end-to-end data flow.

---

## License

Created for the **SWE BuildX 2026** hackathon.
