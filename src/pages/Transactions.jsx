import { useMemo, useState } from 'react';
import { Search, ArrowDownLeft, ArrowUpRight, Scale, Plus, Tag } from 'lucide-react';
import SummaryCard from '../components/SummaryCard';
import RecentTransactions from '../components/RecentTransactions';
import TransactionModal from '../components/TransactionModal';
import ConfirmDialog from '../components/ConfirmDialog';
import CategoryModal from '../components/CategoryModal';
import { formatINR } from '../utils/formatters';
import { formatMonthYear } from '../utils/dateUtils';

export default function Transactions({
  transactions,
  selectedMonth,
  categoryMeta,
  availableCategories,
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
  onAddCategory,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('All Categories');

  // Modal state for adding, editing, confirming deletion, and adding custom categories
  const [modalMode, setModalMode] = useState(null); // 'add' | 'edit' | null
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [deletingTransaction, setDeletingTransaction] = useState(null);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);

  const categories = useMemo(() => {
    const baseList =
      typeFilter === 'income'
        ? availableCategories?.incomeCategories || []
        : typeFilter === 'expense'
        ? availableCategories?.expenseCategories || []
        : availableCategories?.allCategories || [];

    const txCategories = transactions
      .filter((tx) => typeFilter === 'all' || tx.type === typeFilter)
      .map((tx) => tx.category);

    const unique = new Set([...baseList, ...txCategories]);
    return ['All Categories', ...Array.from(unique).sort()];
  }, [transactions, availableCategories, typeFilter]);

  function handleTypeFilterChange(nextType) {
    setTypeFilter(nextType);
    const nextAllowed =
      nextType === 'income'
        ? availableCategories?.incomeCategories || []
        : nextType === 'expense'
        ? availableCategories?.expenseCategories || []
        : availableCategories?.allCategories || [];

    if (categoryFilter !== 'All Categories' && !nextAllowed.includes(categoryFilter)) {
      setCategoryFilter('All Categories');
    }
  }

  // If a category no longer exists after deleting its last item, fall back safely
  const activeCategoryFilter = categories.includes(categoryFilter)
    ? categoryFilter
    : 'All Categories';

  const filteredTransactions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return transactions.filter((tx) => {
      const matchesType = typeFilter === 'all' || tx.type === typeFilter;
      const matchesCategory =
        activeCategoryFilter === 'All Categories' || tx.category === activeCategoryFilter;
      const matchesSearch =
        query === '' ||
        tx.title.toLowerCase().includes(query) ||
        tx.category.toLowerCase().includes(query) ||
        tx.paymentMethod.toLowerCase().includes(query);

      return matchesType && matchesCategory && matchesSearch;
    });
  }, [transactions, searchQuery, typeFilter, activeCategoryFilter]);

  const filteredIncome = filteredTransactions
    .filter((tx) => tx.type === 'income')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const filteredExpenses = filteredTransactions
    .filter((tx) => tx.type === 'expense')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const netFlow = filteredIncome - filteredExpenses;

  function openAddModal() {
    setEditingTransaction(null);
    setModalMode('add');
  }

  function openEditModal(transaction) {
    setEditingTransaction(transaction);
    setModalMode('edit');
  }

  function closeModal() {
    setModalMode(null);
    setEditingTransaction(null);
  }

  async function handleSaveTransaction(entry) {
    const ok =
      modalMode === 'edit'
        ? await onUpdateTransaction(entry)
        : await onAddTransaction(entry);
    if (ok) {
      closeModal();
    }
  }

  async function handleConfirmDelete(transactionId) {
    const ok = await onDeleteTransaction(transactionId);
    if (ok) {
      setDeletingTransaction(null);
    }
  }

  return (
    <>
      <section className="summary-grid-3" aria-label="Filtered transaction totals">
        <SummaryCard
          label="Filtered Income"
          value={formatINR(filteredIncome)}
          icon={ArrowDownLeft}
          variant="income"
          helperText="from matching entries"
        />
        <SummaryCard
          label="Filtered Expenses"
          value={formatINR(filteredExpenses)}
          icon={ArrowUpRight}
          variant="expense"
          helperText="from matching entries"
        />
        <SummaryCard
          label="Net Cash Flow"
          value={formatINR(netFlow, { showSign: true })}
          icon={Scale}
          variant="balance"
          badgeTone={netFlow >= 0 ? 'positive' : 'negative'}
          badgeText={`${filteredTransactions.length} ${
            filteredTransactions.length === 1 ? 'entry' : 'entries'
          }`}
        />
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">All Transactions</h3>
            <p className="card-subtitle">
              Add, edit, delete, search, and filter your{' '}
              {selectedMonth ? formatMonthYear(selectedMonth.year, selectedMonth.month) : 'monthly'}{' '}
              financial records
            </p>
          </div>
          <div className="header-actions-group">
            <button
              type="button"
              className="secondary-btn"
              onClick={() => setIsCategoryModalOpen(true)}
            >
              <Tag size={15} />
              Add Category
            </button>
            <button type="button" className="primary-btn" onClick={openAddModal}>
              <Plus size={16} />
              Add Transaction
            </button>
          </div>
        </div>

        <div className="filter-bar">
          <div className="search-input-wrap">
            <Search size={16} className="search-icon" aria-hidden="true" />
            <input
              type="text"
              className="search-input"
              placeholder="Search title, category, or method..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search transactions"
            />
          </div>

          <div className="filter-controls">
            <div className="pill-group" role="group" aria-label="Filter by type">
              {[
                { id: 'all', label: 'All' },
                { id: 'income', label: 'Income' },
                { id: 'expense', label: 'Expense' },
              ].map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={`pill-btn ${typeFilter === option.id ? 'active' : ''}`}
                  onClick={() => handleTypeFilterChange(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <select
              className="filter-select"
              value={activeCategoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {transactions.length === 0 ? (
          <div className="empty-state">
            <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
              No transactions recorded for{' '}
              {selectedMonth ? formatMonthYear(selectedMonth.year, selectedMonth.month) : 'this month'}
            </p>
            <p style={{ marginTop: 4, marginBottom: 14 }}>
              Click &ldquo;Add Transaction&rdquo; to record your first income or expense entry.
            </p>
            <button type="button" className="primary-btn" onClick={openAddModal}>
              <Plus size={15} />
              Add Transaction
            </button>
          </div>
        ) : filteredTransactions.length === 0 ? (
          <div className="empty-state">
            <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
              No transactions match your search or filters
            </p>
            <p style={{ marginTop: 4, marginBottom: 14 }}>
              Try clearing your search query or resetting the type and category filters.
            </p>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                setSearchQuery('');
                setTypeFilter('all');
                setCategoryFilter('All Categories');
              }}
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <RecentTransactions
            items={filteredTransactions}
            showPaymentMethod
            categoryMeta={categoryMeta}
            onEdit={openEditModal}
            onDelete={setDeletingTransaction}
          />
        )}
      </section>

      <TransactionModal
        isOpen={modalMode !== null}
        mode={modalMode || 'add'}
        initialTransaction={editingTransaction}
        selectedMonth={selectedMonth}
        incomeCategories={availableCategories?.incomeCategories}
        expenseCategories={availableCategories?.expenseCategories}
        onSave={handleSaveTransaction}
        onClose={closeModal}
      />

      <ConfirmDialog
        transaction={deletingTransaction}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingTransaction(null)}
      />

      <CategoryModal
        isOpen={isCategoryModalOpen}
        defaultType={typeFilter === 'income' ? 'income' : 'expense'}
        existingNames={availableCategories?.allCategories || []}
        existingIncomeNames={availableCategories?.incomeCategories || []}
        existingExpenseNames={availableCategories?.expenseCategories || []}
        onSave={async (payload) => {
          const ok = await onAddCategory(payload);
          if (ok) {
            setIsCategoryModalOpen(false);
          }
        }}
        onClose={() => setIsCategoryModalOpen(false)}
      />
    </>
  );
}
