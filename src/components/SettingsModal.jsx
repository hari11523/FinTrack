import { useEffect } from 'react';
import { Compass, FileSpreadsheet, Settings, Sparkles, Wallet, X } from 'lucide-react';

// Settings & Help modal accessible from the top header.
// Allows changing onboarding preference (Beginner vs Experienced), replaying the tour,
// and exporting transactions as CSV.
export default function SettingsModal({
  isOpen,
  preferences,
  selectedMonthLabel,
  onChangeExperience,
  onReplayTour,
  onOpenBudgetAssistant,
  onExportCsvMonth,
  onExportCsvAll,
  onClose,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isBeginner = preferences.budgetExperience === 'beginner';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="summary-icon budget" style={{ width: 38, height: 38 }}>
              <Settings size={18} />
            </div>
            <div>
              <h3 id="settings-modal-title" className="modal-title">
                Settings &amp; Help
              </h3>
              <p className="modal-subtitle">
                Personalise your budgeting mode or replay the guided product tour.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close Settings"
          >
            <X size={18} />
          </button>
        </div>

        <div className="settings-section">
          <label className="form-label">Budgeting Experience</label>
          <p className="form-hint" style={{ marginBottom: 10 }}>
            Switch between beginner guidance and full budget tracking anytime. Your transactions
            are always preserved.
          </p>

          <div className="settings-choice-grid">
            <button
              type="button"
              className={`settings-choice-btn ${isBeginner ? 'active' : ''}`}
              onClick={() => onChangeExperience('beginner')}
            >
              <Sparkles size={16} />
              <div>
                <strong>New to Budgeting</strong>
                <span>Track transactions first, use Budget Assistant when ready</span>
              </div>
            </button>

            <button
              type="button"
              className={`settings-choice-btn ${!isBeginner ? 'active' : ''}`}
              onClick={() => onChangeExperience('experienced')}
            >
              <Wallet size={16} />
              <div>
                <strong>I Know My Budget</strong>
                <span>Show monthly budget limits, utilisation &amp; alerts</span>
              </div>
            </button>
          </div>
        </div>

        <div className="settings-section">
          <label className="form-label">Guidance &amp; Tools</label>
          <div className="settings-actions-row">
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                onClose();
                onReplayTour();
              }}
            >
              <Compass size={15} />
              Replay Product Tour
            </button>

            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                onClose();
                onOpenBudgetAssistant();
              }}
            >
              <Sparkles size={15} />
              Open Budget Assistant
            </button>
          </div>
        </div>

        <div className="settings-section">
          <label className="form-label">Export Data</label>
          <p className="form-hint" style={{ marginBottom: 10 }}>
            Download your transactions as a UTF-8 CSV file for Excel or Google Sheets.
          </p>
          <div className="settings-actions-row">
            <button type="button" className="secondary-btn" onClick={onExportCsvMonth}>
              <FileSpreadsheet size={15} />
              Export {selectedMonthLabel} (CSV)
            </button>
            <button type="button" className="secondary-btn" onClick={onExportCsvAll}>
              <FileSpreadsheet size={15} />
              Export All (CSV)
            </button>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="primary-btn" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
