import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw, TrendingUp } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import AuthPage from './components/AuthPage';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import OnboardingFlow from './components/OnboardingFlow';
import ProductTour, { TOUR_STEPS } from './components/ProductTour';
import BudgetAssistantModal from './components/BudgetAssistantModal';
import SettingsModal from './components/SettingsModal';
import ToastContainer from './components/ToastContainer';
import Dashboard from './pages/Dashboard';
import Transactions from './pages/Transactions';
import Budgets from './pages/Budgets';
import Analytics from './pages/Analytics';
import Reports from './pages/Reports';
import {
  buildCategoryMeta,
  calculateBudgetDetails,
  calculateFinancialSummary,
  calculateMonthlyTrends,
  calculateSpendingByCategory,
  getAvailableCategories,
  sortTransactions,
} from './utils/finance';
import {
  filterTransactionsByMonth,
  formatMonthYear,
  isDateInMonth,
  isFutureMonth,
  loadSelectedMonth,
  saveSelectedMonth,
} from './utils/dateUtils';
import { exportTransactionsCsv } from './utils/exportData';
import {
  deleteTransaction,
  fetchUserWorkspaceData,
  generateClientTransactionId,
  getCategoryKey,
  toBudgetMonth,
  updateTransaction,
  upsertCategoryBudget,
  upsertCategoryBudgetsBatch,
  upsertCustomCategory,
  upsertMonthlyBudget,
  upsertTransaction,
  upsertUserPreferences,
} from './services/financeService';
import {
  countSkippedRecords,
  getMigrationState,
  migrateScopedLocalDataToSupabase,
} from './services/migrationService';

const PAGE_INFO = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'Track your income, spending, and savings at a glance.',
  },
  transactions: {
    title: 'Transactions',
    subtitle: 'Review, search, and filter all your financial entries.',
  },
  budgets: {
    title: 'Budgets',
    subtitle: 'Monitor monthly spending limits across categories.',
  },
  analytics: {
    title: 'Analytics',
    subtitle: 'Understand spending patterns and cash flow trends.',
  },
  reports: {
    title: 'Reports',
    subtitle: 'View and print structured monthly financial summaries.',
  },
};

const EMPTY_BUDGET_CONFIG = { monthlyLimit: null, categories: [] };

export default function App() {
  const { user, loading, isPasswordRecovery, signOut } = useAuth();

  if (loading) {
    return (
      <div className="auth-loading-shell" role="status" aria-live="polite">
        <div className="brand-logo" style={{ width: 44, height: 44 }}>
          <TrendingUp size={22} strokeWidth={2.4} />
        </div>
        <div className="auth-loading-row">
          <Loader2 size={18} className="spin" />
          <span>Loading FinTrack...</span>
        </div>
      </div>
    );
  }

  if (!user || isPasswordRecovery) {
    return <AuthPage initialMode={isPasswordRecovery ? 'reset' : 'login'} />;
  }

  // Keying by user.id guarantees React completely resets state when switching accounts.
  return <FinTrackWorkspace key={user.id} user={user} onSignOut={signOut} />;
}

function FinTrackWorkspace({ user, onSignOut }) {
  const userId = user.id;
  const isMountedRef = useRef(true);

  const [activePage, setActivePage] = useState('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Selected month stays in user-scoped localStorage (UI navigation state)
  const [selectedMonth, setSelectedMonth] = useState(() => loadSelectedMonth(userId));

  // Authoritative state hydrated from Supabase (never overwrites or deletes localStorage backups)
  const [dataLoading, setDataLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [migrationWarning, setMigrationWarning] = useState(null);
  const [retryingMigration, setRetryingMigration] = useState(false);

  const [transactions, setTransactions] = useState([]);
  const [budgetsByMonth, setBudgetsByMonth] = useState({});
  const [customCategories, setCustomCategories] = useState([]);
  const [preferences, setPreferences] = useState({
    userId,
    onboardingCompleted: false,
    budgetExperience: null,
    tourCompleted: false,
    updatedAt: null,
  });

  // Interactive Product Tour, Budget Assistant & Settings modal state
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [tourStepIndex, setTourStepIndex] = useState(0);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const showToast = useCallback((message, type = 'success') => {
    if (!isMountedRef.current) return;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      if (!isMountedRef.current) return;
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  function dismissToast(id) {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }

  useEffect(() => {
    saveSelectedMonth(selectedMonth, userId);
  }, [selectedMonth, userId]);

  const applyRemoteData = useCallback((remoteData) => {
    if (!isMountedRef.current || !remoteData) return;
    setTransactions(remoteData.transactions || []);
    setBudgetsByMonth(remoteData.budgetsByMonth || {});
    setCustomCategories(remoteData.customCategories || []);
    setPreferences(remoteData.preferences);
  }, []);

  // Hydrate workspace from Supabase, running safe one-time migration only when
  // user-scoped localStorage data exists and hasn't been fully migrated yet.
  const hydrateWorkspace = useCallback(
    async ({ isManualRetry = false } = {}) => {
      const activeBudgetMonth = toBudgetMonth(selectedMonth.year, selectedMonth.month);
      if (isManualRetry) {
        setRetryingMigration(true);
      } else {
        setDataLoading(true);
      }
      setLoadError('');

      try {
        const migrationState = getMigrationState(userId);
        let remoteData = null;

        if (migrationState === 'needs-migration' || migrationState === 'needs-attention') {
          const migrationResult = await migrateScopedLocalDataToSupabase(
            userId,
            activeBudgetMonth,
            { shouldContinue: () => isMountedRef.current }
          );

          if (!isMountedRef.current || migrationResult.status === 'cancelled') {
            return;
          }

          if (migrationResult.status === 'migrated') {
            remoteData = migrationResult.remoteData;
            setMigrationWarning(null);
            showToast('Your existing data was migrated to Supabase securely.', 'success');
          } else if (migrationResult.status === 'completed-with-warnings') {
            remoteData = migrationResult.remoteData;
            const skippedTotal = countSkippedRecords(migrationResult.skippedRecords);
            setMigrationWarning({
              message: `${skippedTotal} local record(s) were skipped during migration and preserved in browser storage. Fix them and retry when ready.`,
              issues: migrationResult.issues || [],
            });
          } else if (migrationResult.status === 'verification-failed') {
            remoteData = migrationResult.remoteData || (await fetchUserWorkspaceData(userId));
            setMigrationWarning({
              message:
                'Migration verification could not confirm all records yet. Your browser storage backup is untouched — please retry.',
              issues: migrationResult.issues || [],
            });
          } else {
            remoteData = await fetchUserWorkspaceData(userId);
            setMigrationWarning(null);
          }
        } else {
          remoteData = await fetchUserWorkspaceData(userId);
          setMigrationWarning(null);
        }

        if (!isMountedRef.current) return;
        applyRemoteData(remoteData);
      } catch (error) {
        if (!isMountedRef.current) return;
        console.error('[FinTrack] Failed to load workspace from Supabase:', error);
        setLoadError(
          error?.message ||
            'Unable to connect to Supabase right now. Your local backup data has not been modified.'
        );
      } finally {
        if (isMountedRef.current) {
          setDataLoading(false);
          setRetryingMigration(false);
        }
      }
    },
    // Intentionally run migration/hydration per account (not on every month change)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId, applyRemoteData, showToast]
  );

  useEffect(() => {
    hydrateWorkspace();
  }, [hydrateWorkspace]);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await onSignOut();
    } catch (error) {
      showToast(error?.message || 'Failed to sign out. Please try again.', 'error');
      if (isMountedRef.current) {
        setSigningOut(false);
      }
    }
  }

  const activeMonthKey = toBudgetMonth(selectedMonth.year, selectedMonth.month);
  const activeBudgetConfig = budgetsByMonth[activeMonthKey] || EMPTY_BUDGET_CONFIG;

  // All derived financial numbers, charts, colors, categories, budgets, and reports
  // compute from the currently selected month's transactions and budgets.
  const derivedData = useMemo(() => {
    const categoryMeta = buildCategoryMeta(customCategories);
    const availableCategories = getAvailableCategories(customCategories);
    const monthTransactions = filterTransactionsByMonth(
      transactions,
      selectedMonth.year,
      selectedMonth.month
    );
    const sortedTransactions = sortTransactions(monthTransactions);
    const summary = calculateFinancialSummary(monthTransactions, activeBudgetConfig);
    const categorySpending = calculateSpendingByCategory(monthTransactions, categoryMeta);
    const budgets = calculateBudgetDetails(
      monthTransactions,
      activeBudgetConfig,
      customCategories,
      categoryMeta
    );
    const monthlyTrends = calculateMonthlyTrends(transactions, selectedMonth);

    return {
      categoryMeta,
      availableCategories,
      sortedTransactions,
      summary,
      categorySpending,
      budgets,
      monthlyTrends,
    };
  }, [transactions, activeBudgetConfig, customCategories, selectedMonth]);

  function handleChangeMonth(nextMonth) {
    if (!nextMonth || isFutureMonth(nextMonth.year, nextMonth.month)) {
      return;
    }
    setSelectedMonth({ year: nextMonth.year, month: nextMonth.month });
  }

  function validateTransactionEntry(entry) {
    if (!entry || typeof entry !== 'object') {
      return 'Invalid transaction data.';
    }
    if (typeof entry.title !== 'string' || entry.title.trim().length < 2) {
      return 'Transaction description must be at least 2 characters.';
    }
    if (typeof entry.amount !== 'number' || !Number.isFinite(entry.amount) || entry.amount <= 0) {
      return 'Transaction amount must be a valid positive number.';
    }
    if (entry.type !== 'income' && entry.type !== 'expense') {
      return 'Invalid transaction type.';
    }
    const allowedCats =
      entry.type === 'income'
        ? derivedData.availableCategories.incomeCategories
        : derivedData.availableCategories.expenseCategories;
    if (!allowedCats.includes(entry.category)) {
      return 'Selected category does not match the transaction type.';
    }
    if (!isDateInMonth(entry.date, selectedMonth.year, selectedMonth.month)) {
      return `Invalid transaction date. Must be within ${formatMonthYear(
        selectedMonth.year,
        selectedMonth.month
      )}.`;
    }
    return null;
  }

  async function handleAddTransaction(newEntry) {
    const validationError = validateTransactionEntry(newEntry);
    if (validationError) {
      showToast(validationError, 'error');
      return false;
    }

    const stableClientId =
      newEntry.clientId || newEntry.id || generateClientTransactionId();

    try {
      const saved = await upsertTransaction(userId, {
        ...newEntry,
        id: stableClientId,
        clientId: stableClientId,
      });

      if (!isMountedRef.current) return false;
      setTransactions((prev) => {
        const exists = prev.some((tx) => tx.clientId === saved.clientId || tx.id === saved.id);
        if (exists) {
          return prev.map((tx) =>
            tx.clientId === saved.clientId || tx.id === saved.id ? saved : tx
          );
        }
        return [saved, ...prev];
      });
      showToast('Transaction added successfully.', 'success');
      return true;
    } catch (error) {
      console.error('[FinTrack] Failed to add transaction:', error);
      showToast(error?.message || 'Unable to save transaction. Please try again.', 'error');
      return false;
    }
  }

  async function handleUpdateTransaction(updatedEntry) {
    const validationError = validateTransactionEntry(updatedEntry);
    if (validationError) {
      showToast(validationError, 'error');
      return false;
    }

    const existing = transactions.find(
      (tx) =>
        tx.id === updatedEntry.id ||
        (updatedEntry.clientId && tx.clientId === updatedEntry.clientId)
    );
    if (!existing) {
      showToast('Transaction not found.', 'error');
      return false;
    }
    if (!isDateInMonth(existing.date, selectedMonth.year, selectedMonth.month)) {
      showToast('Could not update transaction outside the selected month.', 'error');
      return false;
    }

    try {
      const saved = await updateTransaction(userId, {
        ...existing,
        ...updatedEntry,
        dbId: existing.dbId || updatedEntry.dbId,
        clientId: existing.clientId || existing.id,
      });

      if (!isMountedRef.current) return false;
      setTransactions((prev) =>
        prev.map((tx) =>
          tx.id === existing.id || (tx.clientId && tx.clientId === saved.clientId) ? saved : tx
        )
      );
      showToast('Transaction updated successfully.', 'success');
      return true;
    } catch (error) {
      console.error('[FinTrack] Failed to update transaction:', error);
      showToast(error?.message || 'Unable to update transaction. Please try again.', 'error');
      return false;
    }
  }

  async function handleDeleteTransaction(transactionId) {
    const target = transactions.find(
      (tx) => tx.id === transactionId || tx.clientId === transactionId
    );
    if (!target) {
      showToast('Transaction not found.', 'error');
      return false;
    }

    try {
      await deleteTransaction(userId, {
        dbId: target.dbId,
        clientId: target.clientId || target.id,
      });

      if (!isMountedRef.current) return false;
      setTransactions((prev) =>
        prev.filter((tx) => tx.id !== target.id && tx.clientId !== target.clientId)
      );
      showToast('Transaction deleted successfully.', 'success');
      return true;
    } catch (error) {
      console.error('[FinTrack] Failed to delete transaction:', error);
      showToast(error?.message || 'Unable to delete transaction. Please try again.', 'error');
      return false;
    }
  }

  async function handleUpdateOverallBudget(newMonthlyLimit) {
    if (typeof newMonthlyLimit !== 'number' || !Number.isFinite(newMonthlyLimit) || newMonthlyLimit <= 0) {
      showToast('Invalid budget amount.', 'error');
      return false;
    }

    try {
      const saved = await upsertMonthlyBudget(userId, activeMonthKey, newMonthlyLimit);
      if (!isMountedRef.current) return false;

      setBudgetsByMonth((prev) => ({
        ...prev,
        [activeMonthKey]: {
          ...(prev[activeMonthKey] || EMPTY_BUDGET_CONFIG),
          monthlyLimit: saved.monthlyLimit,
        },
      }));
      showToast('Budget saved successfully.', 'success');
      return true;
    } catch (error) {
      console.error('[FinTrack] Failed to save monthly budget:', error);
      showToast(error?.message || 'Unable to save budget. Please try again.', 'error');
      return false;
    }
  }

  async function handleUpdateCategoryBudget(categoryName, newLimit) {
    if (typeof newLimit !== 'number' || !Number.isFinite(newLimit) || newLimit <= 0) {
      showToast('Invalid budget amount.', 'error');
      return false;
    }

    try {
      const saved = await upsertCategoryBudget(userId, activeMonthKey, categoryName, newLimit);
      if (!isMountedRef.current) return false;

      setBudgetsByMonth((prev) => {
        const currentMonthBudget = prev[activeMonthKey] || EMPTY_BUDGET_CONFIG;
        const exists = currentMonthBudget.categories.some(
          (item) => item.category === saved.category
        );
        const nextCategories = exists
          ? currentMonthBudget.categories.map((item) =>
              item.category === saved.category
                ? { ...item, id: saved.id, limit: saved.limit }
                : item
            )
          : [
              ...currentMonthBudget.categories,
              { id: saved.id, category: saved.category, limit: saved.limit },
            ];

        return {
          ...prev,
          [activeMonthKey]: {
            ...currentMonthBudget,
            categories: nextCategories,
          },
        };
      });
      showToast('Budget saved successfully.', 'success');
      return true;
    } catch (error) {
      console.error('[FinTrack] Failed to save category budget:', error);
      showToast(error?.message || 'Unable to save category budget. Please try again.', 'error');
      return false;
    }
  }

  function handleExportCsvMonth() {
    if (derivedData.sortedTransactions.length === 0) {
      showToast(
        `No transactions in ${formatMonthYear(selectedMonth.year, selectedMonth.month)} to export.`,
        'info'
      );
      return;
    }
    exportTransactionsCsv(
      derivedData.sortedTransactions,
      formatMonthYear(selectedMonth.year, selectedMonth.month)
    );
    showToast('CSV exported successfully.', 'success');
  }

  function handleExportCsvAll() {
    if (transactions.length === 0) {
      showToast('No transactions available to export.', 'info');
      return;
    }
    exportTransactionsCsv(sortTransactions(transactions), 'all');
    showToast('CSV exported successfully.', 'success');
  }

  async function handleAddCategory({ name, type, color, bg, budgetLimit }) {
    const trimmedName = String(name ?? '').trim();
    const targetKey = getCategoryKey(type, trimmedName);
    const duplicate = customCategories.some(
      (c) => getCategoryKey(c.type, c.name) === targetKey
    );
    if (duplicate) {
      showToast(`An ${type} category named "${trimmedName}" already exists.`, 'error');
      return false;
    }

    try {
      const savedCategory = await upsertCustomCategory(userId, {
        name: trimmedName,
        type,
        color,
        bg,
      });

      if (!isMountedRef.current) return false;
      setCustomCategories((prev) => {
        const exists = prev.some((c) => getCategoryKey(c.type, c.name) === targetKey);
        if (exists) return prev;
        return [...prev, savedCategory];
      });

      if (type === 'expense' && typeof budgetLimit === 'number' && budgetLimit > 0) {
        const savedBudget = await upsertCategoryBudget(
          userId,
          activeMonthKey,
          savedCategory.name,
          budgetLimit
        );
        if (!isMountedRef.current) return false;
        setBudgetsByMonth((prev) => {
          const currentMonthBudget = prev[activeMonthKey] || EMPTY_BUDGET_CONFIG;
          const exists = currentMonthBudget.categories.some(
            (item) => item.category === savedBudget.category
          );
          if (exists) return prev;
          return {
            ...prev,
            [activeMonthKey]: {
              ...currentMonthBudget,
              categories: [
                ...currentMonthBudget.categories,
                {
                  id: savedBudget.id,
                  category: savedBudget.category,
                  limit: savedBudget.limit,
                },
              ],
            },
          };
        });
      }

      showToast(`Category "${savedCategory.name}" added successfully.`, 'success');
      return true;
    } catch (error) {
      console.error('[FinTrack] Failed to add custom category:', error);
      showToast(error?.message || 'Unable to save category. Please try again.', 'error');
      return false;
    }
  }

  // ---------- Onboarding Handlers ----------
  function startTourIfNeeded(alreadyCompleted) {
    if (!alreadyCompleted) {
      setActivePage('dashboard');
      setTourStepIndex(0);
      setIsTourOpen(true);
    }
  }

  async function handleCompleteBeginnerOnboarding() {
    try {
      const savedBudget = await upsertMonthlyBudget(userId, activeMonthKey, null);
      const nextPrefs = {
        ...preferences,
        onboardingCompleted: true,
        budgetExperience: 'beginner',
      };
      const savedPrefs = await upsertUserPreferences(userId, nextPrefs);
      if (!isMountedRef.current) return;

      setBudgetsByMonth((prev) => ({
        ...prev,
        [activeMonthKey]: {
          monthlyLimit: savedBudget.monthlyLimit,
          categories: [],
        },
      }));
      setPreferences(savedPrefs);
      startTourIfNeeded(savedPrefs.tourCompleted);
    } catch (error) {
      console.error('[FinTrack] Failed to complete beginner onboarding:', error);
      showToast(error?.message || 'Unable to save onboarding choice. Please try again.', 'error');
    }
  }

  async function handleCompleteExperiencedOnboarding({ monthlyLimit, categories }) {
    try {
      const savedMonthly = await upsertMonthlyBudget(userId, activeMonthKey, monthlyLimit);
      const savedCategories =
        categories.length > 0
          ? await upsertCategoryBudgetsBatch(userId, activeMonthKey, categories)
          : [];
      const nextPrefs = {
        ...preferences,
        onboardingCompleted: true,
        budgetExperience: 'experienced',
      };
      const savedPrefs = await upsertUserPreferences(userId, nextPrefs);
      if (!isMountedRef.current) return;

      setBudgetsByMonth((prev) => ({
        ...prev,
        [activeMonthKey]: {
          monthlyLimit: savedMonthly.monthlyLimit,
          categories: savedCategories.map((item) => ({
            id: item.id,
            category: item.category,
            limit: item.limit,
          })),
        },
      }));
      setPreferences(savedPrefs);
      showToast('Budget saved successfully.', 'success');
      startTourIfNeeded(savedPrefs.tourCompleted);
    } catch (error) {
      console.error('[FinTrack] Failed to complete experienced onboarding:', error);
      showToast(error?.message || 'Unable to save budget setup. Please try again.', 'error');
    }
  }

  async function handleChangeExperience(nextExperience) {
    try {
      const savedPrefs = await upsertUserPreferences(userId, {
        ...preferences,
        budgetExperience: nextExperience,
      });
      if (!isMountedRef.current) return;

      setPreferences(savedPrefs);
      if (nextExperience === 'experienced' && !activeBudgetConfig.monthlyLimit) {
        setIsSettingsOpen(false);
        setIsAssistantOpen(true);
      }
    } catch (error) {
      console.error('[FinTrack] Failed to update budgeting preference:', error);
      showToast(error?.message || 'Unable to update preference. Please try again.', 'error');
    }
  }

  async function handleApplySuggestedBudgets({ monthlyLimit, categories }) {
    try {
      const savedMonthly = await upsertMonthlyBudget(userId, activeMonthKey, monthlyLimit);
      const savedCategories =
        categories.length > 0
          ? await upsertCategoryBudgetsBatch(userId, activeMonthKey, categories)
          : [];
      const savedPrefs = await upsertUserPreferences(userId, {
        ...preferences,
        onboardingCompleted: true,
        budgetExperience: 'experienced',
      });
      if (!isMountedRef.current) return;

      setBudgetsByMonth((prev) => ({
        ...prev,
        [activeMonthKey]: {
          monthlyLimit: savedMonthly.monthlyLimit,
          categories: savedCategories.map((item) => ({
            id: item.id,
            category: item.category,
            limit: item.limit,
          })),
        },
      }));
      setPreferences(savedPrefs);
      showToast('Suggested budgets saved successfully.', 'success');
    } catch (error) {
      console.error('[FinTrack] Failed to apply suggested budgets:', error);
      showToast(error?.message || 'Unable to apply suggested budgets. Please try again.', 'error');
    }
  }

  // ---------- Product Tour Handlers ----------
  function goToTourStep(nextIndex) {
    const clamped = Math.max(0, Math.min(TOUR_STEPS.length - 1, nextIndex));
    setTourStepIndex(clamped);
    setActivePage(TOUR_STEPS[clamped].pageId);
  }

  async function handleCompleteOrSkipTour() {
    setIsTourOpen(false);
    try {
      const savedPrefs = await upsertUserPreferences(userId, {
        ...preferences,
        tourCompleted: true,
      });
      if (isMountedRef.current) {
        setPreferences(savedPrefs);
      }
    } catch (error) {
      console.error('[FinTrack] Failed to save tour completion:', error);
      showToast(error?.message || 'Could not save tour status.', 'error');
    }
  }

  function handleReplayTour() {
    setActivePage(TOUR_STEPS[0].pageId);
    setTourStepIndex(0);
    setIsTourOpen(true);
  }

  if (dataLoading) {
    return (
      <div className="auth-loading-shell" role="status" aria-live="polite">
        <div className="brand-logo" style={{ width: 44, height: 44 }}>
          <TrendingUp size={22} strokeWidth={2.4} />
        </div>
        <div className="auth-loading-row">
          <Loader2 size={18} className="spin" />
          <span>Syncing your FinTrack workspace...</span>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="auth-shell">
        <div className="auth-card" style={{ textAlign: 'center' }}>
          <div className="summary-icon expense" style={{ width: 48, height: 48, margin: '0 auto 14px' }}>
            <AlertTriangle size={22} />
          </div>
          <h2 className="auth-title">Unable to load your account</h2>
          <p className="auth-subtitle" style={{ marginBottom: 20 }}>
            {loadError}
          </p>
          <div className="header-actions-group" style={{ justifyContent: 'center' }}>
            <button type="button" className="primary-btn" onClick={() => hydrateWorkspace()}>
              <RefreshCw size={15} />
              Retry
            </button>
            <button type="button" className="secondary-btn" onClick={handleSignOut} disabled={signingOut}>
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentInfo = PAGE_INFO[activePage] || PAGE_INFO.dashboard;
  const activeTourPageId = isTourOpen ? TOUR_STEPS[tourStepIndex]?.pageId : null;

  function renderPage() {
    switch (activePage) {
      case 'transactions':
        return (
          <Transactions
            transactions={derivedData.sortedTransactions}
            selectedMonth={selectedMonth}
            categoryMeta={derivedData.categoryMeta}
            availableCategories={derivedData.availableCategories}
            onAddTransaction={handleAddTransaction}
            onUpdateTransaction={handleUpdateTransaction}
            onDeleteTransaction={handleDeleteTransaction}
            onAddCategory={handleAddCategory}
          />
        );
      case 'budgets':
        return (
          <Budgets
            summary={derivedData.summary}
            budgets={derivedData.budgets}
            availableCategories={derivedData.availableCategories}
            budgetExperience={preferences.budgetExperience || 'experienced'}
            onUpdateOverallBudget={handleUpdateOverallBudget}
            onUpdateCategoryBudget={handleUpdateCategoryBudget}
            onAddCategory={handleAddCategory}
            onOpenBudgetAssistant={() => setIsAssistantOpen(true)}
          />
        );
      case 'analytics':
        return (
          <Analytics
            summary={derivedData.summary}
            categorySpending={derivedData.categorySpending}
            budgets={derivedData.budgets}
            monthlyTrends={derivedData.monthlyTrends}
            selectedMonth={selectedMonth}
            totalTransactionsCount={transactions.length}
            availableCategories={derivedData.availableCategories}
            onAddTransaction={handleAddTransaction}
          />
        );
      case 'reports':
        return (
          <Reports
            summary={derivedData.summary}
            budgets={derivedData.budgets}
            monthlyTrends={derivedData.monthlyTrends}
            selectedMonth={selectedMonth}
            transactionCount={derivedData.sortedTransactions.length}
            onExportCsvMonth={handleExportCsvMonth}
            onExportCsvAll={handleExportCsvAll}
          />
        );
      case 'dashboard':
      default:
        return (
          <Dashboard
            summary={derivedData.summary}
            categorySpending={derivedData.categorySpending}
            recentTransactions={derivedData.sortedTransactions.slice(0, 6)}
            topBudgets={derivedData.budgets.slice(0, 4)}
            allBudgets={derivedData.budgets}
            monthlyTrends={derivedData.monthlyTrends}
            categoryMeta={derivedData.categoryMeta}
            budgetExperience={preferences.budgetExperience || 'experienced'}
            onNavigate={setActivePage}
            onOpenBudgetAssistant={() => setIsAssistantOpen(true)}
          />
        );
    }
  }

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        highlightedPageId={activeTourPageId}
        onSelectPage={setActivePage}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        user={user}
        onSignOut={handleSignOut}
        signingOut={signingOut}
      />

      <div className="main-area">
        <Header
          title={currentInfo.title}
          subtitle={currentInfo.subtitle}
          selectedMonth={selectedMonth}
          onChangeMonth={handleChangeMonth}
          onOpenMenu={() => setIsSidebarOpen(true)}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />

        <main className="page-content">
          {migrationWarning && (
            <div className="inline-alert migration-alert" role="alert">
              <div>
                <strong>Migration Attention Needed:</strong> {migrationWarning.message}
              </div>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => hydrateWorkspace({ isManualRetry: true })}
                disabled={retryingMigration}
              >
                <RefreshCw size={14} className={retryingMigration ? 'spin' : undefined} />
                {retryingMigration ? 'Retrying...' : 'Retry Migration'}
              </button>
            </div>
          )}
          {renderPage()}
        </main>
      </div>

      {!preferences.onboardingCompleted && (
        <OnboardingFlow
          expenseCategories={derivedData.availableCategories.expenseCategories}
          categoryMeta={derivedData.categoryMeta}
          initialBudgetConfig={activeBudgetConfig}
          onCompleteBeginner={handleCompleteBeginnerOnboarding}
          onCompleteExperienced={handleCompleteExperiencedOnboarding}
        />
      )}

      <ProductTour
        isOpen={preferences.onboardingCompleted && isTourOpen}
        currentStepIndex={tourStepIndex}
        onNext={() => goToTourStep(tourStepIndex + 1)}
        onPrevious={() => goToTourStep(tourStepIndex - 1)}
        onSkip={handleCompleteOrSkipTour}
        onFinish={handleCompleteOrSkipTour}
      />

      <BudgetAssistantModal
        isOpen={isAssistantOpen}
        transactions={transactions}
        customCategories={customCategories}
        categoryMeta={derivedData.categoryMeta}
        onApplySuggestions={handleApplySuggestedBudgets}
        onClose={() => setIsAssistantOpen(false)}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        preferences={preferences}
        selectedMonthLabel={formatMonthYear(selectedMonth.year, selectedMonth.month)}
        onChangeExperience={handleChangeExperience}
        onReplayTour={handleReplayTour}
        onOpenBudgetAssistant={() => setIsAssistantOpen(true)}
        onExportCsvMonth={handleExportCsvMonth}
        onExportCsvAll={handleExportCsvAll}
        onClose={() => setIsSettingsOpen(false)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
