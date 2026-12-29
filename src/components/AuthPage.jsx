import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  TrendingUp,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function PasswordInput({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoComplete,
  error,
  disabled,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="form-field">
      <label htmlFor={id} className="form-label">
        {label}
      </label>
      <div className="auth-input-wrap">
        <Lock size={16} className="auth-input-icon" aria-hidden="true" />
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          className={`form-input auth-input-padded has-right-icon ${error ? 'has-error' : ''}`}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          disabled={disabled}
        />
        <button
          type="button"
          className="password-toggle-btn"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          title={visible ? 'Hide password' : 'Show password'}
          tabIndex={-1}
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      {error && <span className="form-error">{error}</span>}
    </div>
  );
}

function mapAuthError(error) {
  const msg = (error?.message || '').toLowerCase();
  if (msg.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please try again.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Please verify your email address using the link we sent to your inbox.';
  }
  if (msg.includes('user already registered')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  return error?.message || 'Something went wrong. Please try again.';
}

export default function AuthPage({ initialMode = 'login' }) {
  const {
    isSupabaseConfigured,
    isPasswordRecovery,
    recoveryStatus,
    recoveryError,
    signIn,
    signUp,
    sendPasswordReset,
    updatePassword,
    clearPasswordRecovery,
  } = useAuth();

  const [mode, setMode] = useState(isPasswordRecovery ? 'reset' : initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [formBanner, setFormBanner] = useState(null); // { type: 'error' | 'success', text: string }
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isPasswordRecovery) {
      setMode('reset');
      setErrors({});
      setFormBanner(null);
    }
  }, [isPasswordRecovery, recoveryStatus]);

  function switchMode(nextMode) {
    setMode(nextMode);
    setErrors({});
    setFormBanner(null);
    setPassword('');
    setConfirmPassword('');
  }

  function clearFieldError(field) {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  }

  async function handleLogin(event) {
    event.preventDefault();
    if (submitting) return;

    const nextErrors = {};
    if (!email.trim()) {
      nextErrors.email = 'Email address is required.';
    } else if (!EMAIL_PATTERN.test(email.trim())) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (!password) {
      nextErrors.password = 'Password is required.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setFormBanner(null);

    try {
      await signIn({ email, password });
    } catch (error) {
      setFormBanner({ type: 'error', text: mapAuthError(error) });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSignup(event) {
    event.preventDefault();
    if (submitting) return;

    const nextErrors = {};
    if (!fullName.trim()) {
      nextErrors.fullName = 'Full name is required.';
    } else if (fullName.trim().length < 2) {
      nextErrors.fullName = 'Full name must be at least 2 characters.';
    }

    if (!email.trim()) {
      nextErrors.email = 'Email address is required.';
    } else if (!EMAIL_PATTERN.test(email.trim())) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    if (!password) {
      nextErrors.password = 'Password is required.';
    } else if (password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.';
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your password.';
    } else if (password !== confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setFormBanner(null);

    try {
      const data = await signUp({ fullName, email, password });
      // If Supabase requires email confirmation, session will be null until confirmed.
      if (!data?.session) {
        setFormBanner({
          type: 'success',
          text: 'Account created! Please check your email inbox for a confirmation link before signing in.',
        });
        setPassword('');
        setConfirmPassword('');
      }
    } catch (error) {
      setFormBanner({ type: 'error', text: mapAuthError(error) });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotPassword(event) {
    event.preventDefault();
    if (submitting) return;

    const nextErrors = {};
    if (!email.trim()) {
      nextErrors.email = 'Email address is required.';
    } else if (!EMAIL_PATTERN.test(email.trim())) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setFormBanner(null);

    try {
      await sendPasswordReset(email);
      setFormBanner({
        type: 'success',
        text: 'Password reset link sent! Check your email inbox to set a new password.',
      });
    } catch (error) {
      setFormBanner({ type: 'error', text: mapAuthError(error) });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword(event) {
    event.preventDefault();
    if (submitting) return;

    const nextErrors = {};
    if (!password) {
      nextErrors.password = 'New password is required.';
    } else if (password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.';
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your new password.';
    } else if (password !== confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setFormBanner(null);

    try {
      await updatePassword(password);
      setPassword('');
      setConfirmPassword('');
      setFormBanner(null);
    } catch (error) {
      setFormBanner({ type: 'error', text: mapAuthError(error) });
    } finally {
      setSubmitting(false);
    }
  }

  const headingMap = {
    login: {
      title: 'Welcome back',
      subtitle: 'Sign in to access your FinTrack personal finance dashboard.',
    },
    signup: {
      title: 'Create your account',
      subtitle: 'Start tracking your income, expenses, and budgets securely.',
    },
    forgot: {
      title: 'Reset your password',
      subtitle: 'Enter your email address and we will send you a recovery link.',
    },
    reset: {
      title: 'Set a new password',
      subtitle: 'Choose a strong password for your FinTrack account.',
    },
  };

  const currentHeading = headingMap[mode] || headingMap.login;

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-logo">
            <TrendingUp size={20} strokeWidth={2.4} />
          </div>
          <div>
            <h1 className="auth-brand-name">FinTrack</h1>
            <p className="auth-brand-tagline">Personal Finance &amp; Spending Intelligence</p>
          </div>
        </div>

        <div className="auth-heading-block">
          <h2 className="auth-title">{currentHeading.title}</h2>
          <p className="auth-subtitle">{currentHeading.subtitle}</p>
        </div>

        {!isSupabaseConfigured && (
          <div className="auth-banner error" role="alert">
            <AlertCircle size={16} />
            <span>
              Supabase is not configured. Add <code>VITE_SUPABASE_URL</code> and{' '}
              <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> to <code>.env.local</code> and restart
              the dev server.
            </span>
          </div>
        )}

        {formBanner && (
          <div
            className={`auth-banner ${formBanner.type}`}
            role={formBanner.type === 'error' ? 'alert' : 'status'}
          >
            {formBanner.type === 'error' ? (
              <AlertCircle size={16} />
            ) : (
              <CheckCircle2 size={16} />
            )}
            <span>{formBanner.text}</span>
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="auth-form" noValidate>
            <div className="form-field">
              <label htmlFor="login-email" className="form-label">
                Email Address
              </label>
              <div className="auth-input-wrap">
                <Mail size={16} className="auth-input-icon" aria-hidden="true" />
                <input
                  id="login-email"
                  type="email"
                  className={`form-input auth-input-padded ${errors.email ? 'has-error' : ''}`}
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError('email');
                  }}
                  autoComplete="email"
                  disabled={submitting}
                  autoFocus
                />
              </div>
              {errors.email && <span className="form-error">{errors.email}</span>}
            </div>

            <PasswordInput
              id="login-password"
              label="Password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFieldError('password');
              }}
              placeholder="Enter your password"
              autoComplete="current-password"
              error={errors.password}
              disabled={submitting}
            />

            <div className="auth-forgot-row">
              <button
                type="button"
                className="link-btn"
                onClick={() => switchMode('forgot')}
                disabled={submitting}
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              className="primary-btn auth-submit-btn"
              disabled={submitting || !isSupabaseConfigured}
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="spin" />
                  Signing in...
                </>
              ) : (
                'Sign In'
              )}
            </button>

            <p className="auth-switch-text">
              Don&apos;t have an account?{' '}
              <button
                type="button"
                className="link-btn auth-inline-link"
                onClick={() => switchMode('signup')}
                disabled={submitting}
              >
                Create account
              </button>
            </p>
          </form>
        )}

        {mode === 'signup' && (
          <form onSubmit={handleSignup} className="auth-form" noValidate>
            <div className="form-field">
              <label htmlFor="signup-name" className="form-label">
                Full Name
              </label>
              <div className="auth-input-wrap">
                <User size={16} className="auth-input-icon" aria-hidden="true" />
                <input
                  id="signup-name"
                  type="text"
                  className={`form-input auth-input-padded ${errors.fullName ? 'has-error' : ''}`}
                  placeholder="Aarav Patel"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    clearFieldError('fullName');
                  }}
                  autoComplete="name"
                  disabled={submitting}
                  autoFocus
                />
              </div>
              {errors.fullName && <span className="form-error">{errors.fullName}</span>}
            </div>

            <div className="form-field">
              <label htmlFor="signup-email" className="form-label">
                Email Address
              </label>
              <div className="auth-input-wrap">
                <Mail size={16} className="auth-input-icon" aria-hidden="true" />
                <input
                  id="signup-email"
                  type="email"
                  className={`form-input auth-input-padded ${errors.email ? 'has-error' : ''}`}
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError('email');
                  }}
                  autoComplete="email"
                  disabled={submitting}
                />
              </div>
              {errors.email && <span className="form-error">{errors.email}</span>}
            </div>

            <PasswordInput
              id="signup-password"
              label="Password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFieldError('password');
              }}
              placeholder="At least 6 characters"
              autoComplete="new-password"
              error={errors.password}
              disabled={submitting}
            />

            <PasswordInput
              id="signup-confirm-password"
              label="Confirm Password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                clearFieldError('confirmPassword');
              }}
              placeholder="Re-enter your password"
              autoComplete="new-password"
              error={errors.confirmPassword}
              disabled={submitting}
            />

            <button
              type="submit"
              className="primary-btn auth-submit-btn"
              disabled={submitting || !isSupabaseConfigured}
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="spin" />
                  Creating account...
                </>
              ) : (
                'Create Account'
              )}
            </button>

            <p className="auth-switch-text">
              Already have an account?{' '}
              <button
                type="button"
                className="link-btn auth-inline-link"
                onClick={() => switchMode('login')}
                disabled={submitting}
              >
                Sign in
              </button>
            </p>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgotPassword} className="auth-form" noValidate>
            <div className="form-field">
              <label htmlFor="forgot-email" className="form-label">
                Email Address
              </label>
              <div className="auth-input-wrap">
                <Mail size={16} className="auth-input-icon" aria-hidden="true" />
                <input
                  id="forgot-email"
                  type="email"
                  className={`form-input auth-input-padded ${errors.email ? 'has-error' : ''}`}
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError('email');
                  }}
                  autoComplete="email"
                  disabled={submitting}
                  autoFocus
                />
              </div>
              {errors.email && <span className="form-error">{errors.email}</span>}
            </div>

            <button
              type="submit"
              className="primary-btn auth-submit-btn"
              disabled={submitting || !isSupabaseConfigured}
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="spin" />
                  Sending link...
                </>
              ) : (
                'Send Reset Link'
              )}
            </button>

            <button
              type="button"
              className="secondary-btn auth-submit-btn"
              onClick={() => switchMode('login')}
              disabled={submitting}
            >
              <ArrowLeft size={15} />
              Back to Sign In
            </button>
          </form>
        )}

        {mode === 'reset' && recoveryStatus === 'verifying' && (
          <div className="auth-verifying-state" role="status" aria-live="polite">
            <Loader2 size={24} className="spin" />
            <p>Verifying your password reset link...</p>
          </div>
        )}

        {mode === 'reset' && recoveryStatus === 'error' && (
          <div className="auth-form">
            <div className="auth-banner error" role="alert">
              <AlertCircle size={16} />
              <span>
                {recoveryError ||
                  'This password reset link is invalid, expired, or has already been used.'}
              </span>
            </div>

            <button
              type="button"
              className="primary-btn auth-submit-btn"
              onClick={() => {
                clearPasswordRecovery();
                switchMode('forgot');
              }}
            >
              Request New Reset Link
            </button>

            <button
              type="button"
              className="secondary-btn auth-submit-btn"
              onClick={() => {
                clearPasswordRecovery();
                switchMode('login');
              }}
            >
              <ArrowLeft size={15} />
              Back to Sign In
            </button>
          </div>
        )}

        {mode === 'reset' && recoveryStatus === 'success' && (
          <div className="auth-form">
            <div className="auth-banner success" role="status">
              <CheckCircle2 size={16} />
              <span>
                Password updated successfully! You can now sign in with your new password.
              </span>
            </div>

            <button
              type="button"
              className="primary-btn auth-submit-btn"
              onClick={() => {
                clearPasswordRecovery();
                switchMode('login');
              }}
            >
              Back to Sign In
            </button>
          </div>
        )}

        {mode === 'reset' && recoveryStatus === 'ready' && (
          <form onSubmit={handleResetPassword} className="auth-form" noValidate>
            <PasswordInput
              id="reset-password"
              label="New Password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFieldError('password');
              }}
              placeholder="At least 6 characters"
              autoComplete="new-password"
              error={errors.password}
              disabled={submitting}
            />

            <PasswordInput
              id="reset-confirm-password"
              label="Confirm New Password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                clearFieldError('confirmPassword');
              }}
              placeholder="Re-enter your new password"
              autoComplete="new-password"
              error={errors.confirmPassword}
              disabled={submitting}
            />

            <button
              type="submit"
              className="primary-btn auth-submit-btn"
              disabled={submitting || !isSupabaseConfigured}
            >
              {submitting ? (
                <>
                  <Loader2 size={16} className="spin" />
                  Updating password...
                </>
              ) : (
                'Update Password'
              )}
            </button>

            <button
              type="button"
              className="secondary-btn auth-submit-btn"
              onClick={() => {
                clearPasswordRecovery();
                switchMode('login');
              }}
              disabled={submitting}
            >
              <ArrowLeft size={15} />
              Back to Sign In
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
