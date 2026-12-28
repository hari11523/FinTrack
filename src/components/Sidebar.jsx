import {
  LayoutDashboard,
  ArrowLeftRight,
  Wallet,
  BarChart3,
  FileText,
  TrendingUp,
  LogOut,
  X,
} from 'lucide-react';

// Navigation items shown in the left sidebar
export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
  { id: 'budgets', label: 'Budgets', icon: Wallet },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'reports', label: 'Reports', icon: FileText },
];

function getInitials(name, email) {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function Sidebar({
  activePage,
  highlightedPageId = null,
  onSelectPage,
  isOpen,
  onClose,
  user,
  onSignOut,
  signingOut = false,
}) {
  const displayName =
    user?.user_metadata?.full_name?.trim() ||
    user?.email?.split('@')[0] ||
    'FinTrack User';
  const displayRole = user?.email || 'Personal Account';
  const initials = getInitials(user?.user_metadata?.full_name, user?.email);
  function handleNavClick(pageId) {
    onSelectPage(pageId);
    onClose(); // Auto-close drawer on mobile after selecting a page
  }

  return (
    <>
      <div
        className={`sidebar-overlay ${isOpen ? 'open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className={`sidebar ${isOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <div className="brand-logo">
            <TrendingUp size={20} strokeWidth={2.4} />
          </div>
          <div className="brand-text">
            <h1>FinTrack</h1>
            <span>Spending Intelligence</span>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={onClose}
            aria-label="Close navigation menu"
          >
            <X size={20} />
          </button>
        </div>

        <p className="nav-section-label">Menu</p>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            const isTourHighlighted = highlightedPageId === item.id;

            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${isActive ? 'active' : ''} ${
                  isTourHighlighted ? 'tour-highlight' : ''
                }`}
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon size={18} strokeWidth={isActive ? 2.2 : 1.9} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="user-avatar">{initials}</div>
          <div className="user-info">
            <p className="user-name" title={displayName}>
              {displayName}
            </p>
            <p className="user-role" title={displayRole}>
              {displayRole}
            </p>
          </div>
          {onSignOut && (
            <button
              type="button"
              className="sidebar-logout-btn"
              onClick={onSignOut}
              disabled={signingOut}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={16} />
            </button>
          )}
        </div>
      </aside>
    </>
  );
}
