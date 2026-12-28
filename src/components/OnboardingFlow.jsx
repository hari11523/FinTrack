import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import CategoryIcon from './CategoryIcon';
import { formatINR } from '../utils/formatters';

// Full-screen onboarding experience shown once for new users.
// Preserves FinTrack's visual tokens and prepares preferences for future
// per-account Supabase storage.
export default function OnboardingFlow({
  expenseCategories = [],
  categoryMeta = {},
  initialBudgetConfig = null,
  onCompleteBeginner,
  onCompleteExperienced,
}) {
  const [step, setStep] = useState('choice'); // 'choice' | 'experienced-setup'
  const [overallBudget, setOverallBudget] = useState(() =>
    initialBudgetConfig?.monthlyLimit ? String(initialBudgetConfig.monthlyLimit) : ''
  );
  const [categoryLimits, setCategoryLimits] = useState(() => {
    const initial = {};
    expenseCategories.forEach((cat) => {
      const existing = initialBudgetConfig?.categories?.find((c) => c.category === cat);
      initial[cat] = existing?.limit ? String(existing.limit) : '';
    });
    return initial;
  });
  const [errors, setErrors] = useState({});

  function handleCategoryInput(category, value) {
    setCategoryLimits((prev) => ({ ...prev, [category]: value }));
    if (errors[`cat:${category}`]) {
      setErrors((prev) => ({ ...prev, [`cat:${category}`]: undefined }));
    }
  }

  function validateOverallOnly() {
    const nextErrors = {};
    const trimmed = overallBudget.trim();
    const numeric = Number(trimmed);

    if (!trimmed) {
      nextErrors.overall = 'Overall monthly budget is required.';
    } else if (!Number.isFinite(numeric) || numeric <= 0) {
      nextErrors.overall = 'Overall monthly budget must be greater than ₹0.';
    }

    return nextErrors;
  }

  function handleSaveExperienced({ skipCategories = false }) {
    const nextErrors = validateOverallOnly();
    const parsedCategories = [];

    if (!skipCategories) {
      expenseCategories.forEach((category) => {
        const raw = (categoryLimits[category] || '').trim();
        if (raw === '') return; // Blank category means user left it unset

        const num = Number(raw);
        if (!Number.isFinite(num) || num <= 0) {
          nextErrors[`cat:${category}`] = 'Must be greater than ₹0.';
        } else {
          parsedCategories.push({
            category,
            limit: Math.round(num * 100) / 100,
          });
        }
      });
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    const monthlyLimit = Math.round(Number(overallBudget.trim()) * 100) / 100;
    onCompleteExperienced({
      monthlyLimit,
      categories: skipCategories ? [] : parsedCategories,
    });
  }

  return (
    <div className="onboarding-shell" role="dialog" aria-modal="true" aria-labelledby="onboarding-heading">
      <div className="onboarding-card">
        <div className="onboarding-brand">
          <div className="brand-logo">
            <TrendingUp size={20} strokeWidth={2.4} />
          </div>
          <div>
            <span className="onboarding-eyebrow">Welcome to FinTrack</span>
            <h1 id="onboarding-heading" className="onboarding-title">
              {step === 'choice'
                ? 'How would you like to get started?'
                : 'Set up your monthly budget'}
            </h1>
          </div>
        </div>

        {step === 'choice' ? (
          <>
            <p className="onboarding-lead">
              Choose the experience that fits you best. You can change this anytime in Settings.
            </p>

            <div className="onboarding-options-grid">
              {/* OPTION A: BEGINNER */}
              <div className="onboarding-option-card">
                <div className="onboarding-option-icon beginner">
                  <Sparkles size={22} />
                </div>
                <div className="onboarding-option-body">
                  <span className="onboarding-option-tag">Option A · Beginner Friendly</span>
                  <h2>I&apos;m new to budgeting</h2>
                  <p className="onboarding-option-quote">
                    &ldquo;I don&apos;t know how much I should allocate to different categories.&rdquo;
                  </p>
                  <ul className="onboarding-bullets">
                    <li>
                      <CheckCircle2 size={15} />
                      <span>Start recording transactions immediately — no budgets required</span>
                    </li>
                    <li>
                      <CheckCircle2 size={15} />
                      <span>
                        FinTrack&apos;s Budget Assistant can analyse your spending habits and suggest
                        budgets later
                      </span>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  className="primary-btn onboarding-option-btn"
                  onClick={onCompleteBeginner}
                >
                  Start Without Budgets
                  <ArrowRight size={16} />
                </button>
              </div>

              {/* OPTION B: EXPERIENCED */}
              <div className="onboarding-option-card">
                <div className="onboarding-option-icon experienced">
                  <Wallet size={22} />
                </div>
                <div className="onboarding-option-body">
                  <span className="onboarding-option-tag">Option B · Custom Targets</span>
                  <h2>I know my budget</h2>
                  <p className="onboarding-option-quote">
                    &ldquo;I already know how much I want to spend.&rdquo;
                  </p>
                  <ul className="onboarding-bullets">
                    <li>
                      <CheckCircle2 size={15} />
                      <span>Set your overall monthly spending limit in INR (₹)</span>
                    </li>
                    <li>
                      <CheckCircle2 size={15} />
                      <span>Configure category budgets now or skip and add them later</span>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  className="secondary-btn onboarding-option-btn"
                  onClick={() => {
                    setErrors({});
                    setStep('experienced-setup');
                  }}
                >
                  Configure My Budget
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </>
        ) : (
          <form
            className="onboarding-setup-form"
            onSubmit={(e) => {
              e.preventDefault();
              handleSaveExperienced({ skipCategories: false });
            }}
            noValidate
          >
            <div className="form-field">
              <label htmlFor="onboarding-overall-budget" className="form-label">
                Overall Monthly Budget (₹) <span style={{ color: 'var(--color-expense)' }}>*</span>
              </label>
              <input
                id="onboarding-overall-budget"
                type="number"
                step="any"
                min="0"
                className={`form-input tabular ${errors.overall ? 'has-error' : ''}`}
                placeholder="e.g., 75000"
                value={overallBudget}
                onChange={(e) => {
                  setOverallBudget(e.target.value);
                  if (errors.overall) setErrors((prev) => ({ ...prev, overall: undefined }));
                }}
                autoFocus
              />
              {errors.overall && <span className="form-error">{errors.overall}</span>}
            </div>

            <div className="onboarding-categories-box">
              <div className="onboarding-categories-head">
                <div>
                  <h3 style={{ fontSize: 14, fontWeight: 600 }}>
                    Category Budgets <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(Optional)</span>
                  </h3>
                  <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    Leave any category blank or skip this step to configure category limits later.
                  </p>
                </div>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => handleSaveExperienced({ skipCategories: true })}
                >
                  Skip category setup
                </button>
              </div>

              <div className="onboarding-cat-grid">
                {expenseCategories.map((category) => {
                  const meta = categoryMeta[category] || { color: '#0f766e', bg: '#e6f4f1' };
                  const err = errors[`cat:${category}`];

                  return (
                    <div key={category} className="onboarding-cat-item">
                      <div className="onboarding-cat-label">
                        <span
                          className="onboarding-cat-dot"
                          style={{ backgroundColor: meta.bg, color: meta.color }}
                        >
                          <CategoryIcon category={category} size={14} />
                        </span>
                        <span>{category}</span>
                      </div>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        aria-label={`${category} budget`}
                        className={`form-input tabular ${err ? 'has-error' : ''}`}
                        placeholder="Optional ₹"
                        value={categoryLimits[category] || ''}
                        onChange={(e) => handleCategoryInput(category, e.target.value)}
                      />
                      {err && <span className="form-error">{err}</span>}
                    </div>
                  );
                })}
              </div>
            </div>

            {overallBudget && Number(overallBudget) > 0 && (
              <div className="onboarding-preview-note">
                <Compass size={15} />
                <span>
                  Your overall monthly limit will be set to{' '}
                  <strong className="tabular">{formatINR(Number(overallBudget))}</strong>.
                </span>
              </div>
            )}

            <div className="onboarding-setup-actions">
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setStep('choice')}
              >
                <ArrowLeft size={15} />
                Back
              </button>

              <div className="header-actions-group">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => handleSaveExperienced({ skipCategories: true })}
                >
                  Skip Category Budgets
                </button>
                <button type="submit" className="primary-btn">
                  Save &amp; Continue
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
