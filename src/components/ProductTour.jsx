import { ArrowLeft, ArrowRight, Compass, X } from 'lucide-react';

export const TOUR_STEPS = [
  {
    pageId: 'dashboard',
    title: 'Dashboard',
    description:
      'See your Total Income, Total Expenses, Remaining Balance, and budget status at a glance — along with live cash flow and category charts.',
  },
  {
    pageId: 'transactions',
    title: 'Transactions',
    description:
      'Record new income or expenses, edit or delete entries, create custom categories, and filter by type, category, or search query.',
  },
  {
    pageId: 'budgets',
    title: 'Budgets',
    description:
      'Manage your overall monthly spending limit, customize individual category budgets, or let Budget Assistant suggest targets for you.',
  },
  {
    pageId: 'analytics',
    title: 'Analytics',
    description:
      'Explore 6-month savings trends, income vs. expense comparisons, category share charts, and automatic spending insights.',
  },
  {
    pageId: 'reports',
    title: 'Reports',
    description:
      'Review structured monthly cash flow statements and category budget variance tables, or print a clean financial report.',
  },
];

// Non-blocking guided product tour that highlights the active sidebar section
// one step at a time and never forces the user to finish.
export default function ProductTour({
  isOpen,
  currentStepIndex,
  onNext,
  onPrevious,
  onSkip,
  onFinish,
}) {
  if (!isOpen) return null;

  const totalSteps = TOUR_STEPS.length;
  const step = TOUR_STEPS[currentStepIndex] || TOUR_STEPS[0];
  const isFirst = currentStepIndex === 0;
  const isLast = currentStepIndex === totalSteps - 1;

  return (
    <div
      className="tour-card"
      role="dialog"
      aria-label="FinTrack Product Tour"
      aria-live="polite"
    >
      <div className="tour-card-top">
        <span className="tour-step-pill">
          <Compass size={13} />
          Step {currentStepIndex + 1} of {totalSteps}
        </span>
        <button
          type="button"
          className="modal-close-btn"
          onClick={onSkip}
          aria-label="Close product tour"
        >
          <X size={16} />
        </button>
      </div>

      <h3 className="tour-title">{step.title}</h3>
      <p className="tour-description">{step.description}</p>

      <div className="tour-dots" aria-hidden="true">
        {TOUR_STEPS.map((item, idx) => (
          <span
            key={item.pageId}
            className={`tour-dot ${idx === currentStepIndex ? 'active' : ''}`}
          />
        ))}
      </div>

      <div className="tour-actions">
        <button type="button" className="link-btn" onClick={onSkip}>
          Skip Tour
        </button>

        <div className="tour-nav-btns">
          {!isFirst && (
            <button type="button" className="secondary-btn" onClick={onPrevious}>
              <ArrowLeft size={14} />
              Previous
            </button>
          )}
          <button
            type="button"
            className="primary-btn"
            onClick={isLast ? onFinish : onNext}
          >
            {isLast ? 'Finish Tour' : 'Next'}
            {!isLast && <ArrowRight size={14} />}
          </button>
        </div>
      </div>
    </div>
  );
}
