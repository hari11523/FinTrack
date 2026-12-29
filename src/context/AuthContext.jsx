import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const AuthContext = createContext(null);

export const PRODUCTION_APP_URL = 'https://fin-track-mu-weld.vercel.app';
const LOCAL_DEV_URL = 'http://localhost:5173';

// Environment-aware redirect URL helper.
// Uses the Vercel production URL in production builds, and localhost:5173 in local dev.
export function getAppRedirectUrl() {
  if (import.meta.env.PROD) {
    return `${PRODUCTION_APP_URL}/`;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    if (
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1'
    ) {
      return `${window.location.origin}/`;
    }
    return `${window.location.origin}/`;
  }
  return `${LOCAL_DEV_URL}/`;
}

function readRecoveryStateFromUrl() {
  if (typeof window === 'undefined') return null;

  const searchParams = new URLSearchParams(window.location.search);
  const hashRaw = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const hashParams = new URLSearchParams(hashRaw);

  // 1. Check for recovery/auth errors returned by Supabase (expired or already-used link)
  const errorCode = hashParams.get('error_code') || searchParams.get('error_code');
  const errorType = hashParams.get('error') || searchParams.get('error');
  const errorDescription =
    hashParams.get('error_description') || searchParams.get('error_description');

  if (errorCode || errorType) {
    return {
      kind: 'error',
      errorCode: errorCode || '',
      errorDescription: errorDescription || '',
    };
  }

  // 2. Check for custom TokenHash recovery link (?token_hash=...&type=recovery)
  const tokenHash = searchParams.get('token_hash');
  const searchType = searchParams.get('type');
  if (tokenHash && searchType === 'recovery') {
    return {
      kind: 'token_hash',
      tokenHash,
    };
  }

  // 3. Check for default Supabase implicit-flow recovery link (#access_token=...&type=recovery)
  const hashType = hashParams.get('type');
  const accessToken = hashParams.get('access_token');
  const refreshToken = hashParams.get('refresh_token');
  if (hashType === 'recovery' && accessToken && refreshToken) {
    return {
      kind: 'implicit',
      accessToken,
      refreshToken,
    };
  }

  return null;
}

function scrubRecoveryParamsFromUrl() {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  const url = new URL(window.location.href);
  url.searchParams.delete('token_hash');
  url.searchParams.delete('type');
  url.searchParams.delete('error');
  url.searchParams.delete('error_code');
  url.searchParams.delete('error_description');

  // Clear auth/recovery hash fragment after tokens have been extracted into memory.
  const hashRaw = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash;
  if (
    hashRaw.includes('access_token=') ||
    hashRaw.includes('refresh_token=') ||
    hashRaw.includes('type=recovery') ||
    hashRaw.includes('error=') ||
    hashRaw.includes('error_code=')
  ) {
    url.hash = '';
  }

  const nextUrl = `${url.pathname}${url.search}${url.hash}`;
  window.history.replaceState({}, document.title, nextUrl || '/');
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  // Password recovery state machine:
  // 'idle' | 'verifying' | 'ready' | 'error' | 'success'
  const [recoveryStatus, setRecoveryStatus] = useState('idle');
  const [recoveryError, setRecoveryError] = useState('');
  const recoveryStartedRef = useRef(false);

  const isPasswordRecovery = recoveryStatus !== 'idle';

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return undefined;
    }

    let isMounted = true;

    async function initAuth() {
      // Extract recovery tokens/errors BEFORE scrubbing the URL hash or query string.
      const recoveryState = readRecoveryStateFromUrl();

      if (recoveryState && !recoveryStartedRef.current) {
        recoveryStartedRef.current = true;
        // Scrub tokens/errors from URL only AFTER extracting them into memory.
        scrubRecoveryParamsFromUrl();

        if (recoveryState.kind === 'error') {
          if (!isMounted) return;
          setRecoveryStatus('error');
          setRecoveryError(
            recoveryState.errorCode === 'otp_expired'
              ? 'This password reset link has expired or has already been used. Please request a new reset link.'
              : 'This password reset link is invalid, expired, or has already been used. Please request a new reset link.'
          );
          setLoading(false);
          return;
        }

        if (!isMounted) return;
        // Block the normal dashboard immediately while recovery verification runs.
        setRecoveryStatus('verifying');
        setRecoveryError('');
        setLoading(false);

        try {
          let result;
          if (recoveryState.kind === 'token_hash') {
            result = await supabase.auth.verifyOtp({
              token_hash: recoveryState.tokenHash,
              type: 'recovery',
            });
          } else {
            result = await supabase.auth.setSession({
              access_token: recoveryState.accessToken,
              refresh_token: recoveryState.refreshToken,
            });
          }

          if (!isMounted) return;

          if (result.error || !result.data?.session) {
            setSession(null);
            setUser(null);
            setRecoveryStatus('error');
            setRecoveryError(
              'This password reset link is invalid, expired, or has already been used. Please request a new reset link.'
            );
            return;
          }

          setSession(result.data.session);
          setUser(result.data.session.user ?? null);
          setRecoveryStatus('ready');
        } catch {
          if (!isMounted) return;
          setSession(null);
          setUser(null);
          setRecoveryStatus('error');
          setRecoveryError(
            'Unable to verify this password reset link. Please request a new reset link.'
          );
        }
        return;
      }

      // Standard session restoration when NOT arriving via a recovery link.
      try {
        const { data, error } = await supabase.auth.getSession();
        if (!isMounted) return;
        if (error) {
          console.error('[FinTrack] Failed to restore session:', error.message);
        }
        setSession(data?.session ?? null);
        setUser(data?.session?.user ?? null);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    initAuth();

    // Listen for auth state changes (sign in, sign out, token refresh, legacy recovery event).
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return;

      if (event === 'PASSWORD_RECOVERY') {
        setSession(nextSession ?? null);
        setUser(nextSession?.user ?? null);
        setRecoveryStatus('ready');
        setRecoveryError('');
        return;
      }

      if (event === 'SIGNED_OUT') {
        setSession(null);
        setUser(null);
        setRecoveryStatus((prev) => (prev === 'success' || prev === 'error' ? prev : 'idle'));
        return;
      }

      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);
    });

    return () => {
      isMounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  async function signUp({ fullName, email, password }) {
    if (!supabase) {
      throw new Error('Supabase is not configured. Check your .env.local file.');
    }

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: fullName.trim(),
        },
        emailRedirectTo: getAppRedirectUrl(),
      },
    });

    if (error) {
      throw error;
    }

    return data;
  }

  async function signIn({ email, password }) {
    if (!supabase) {
      throw new Error('Supabase is not configured. Check your .env.local file.');
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      throw error;
    }

    setRecoveryStatus('idle');
    setRecoveryError('');
    return data;
  }

  async function signOut() {
    if (!supabase) return;

    const { error } = await supabase.auth.signOut();
    if (error) {
      throw error;
    }

    setSession(null);
    setUser(null);
    setRecoveryStatus('idle');
    setRecoveryError('');
  }

  async function sendPasswordReset(email) {
    if (!supabase) {
      throw new Error('Supabase is not configured. Check your .env.local file.');
    }

    const { data, error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: getAppRedirectUrl(),
    });

    if (error) {
      throw error;
    }

    return data;
  }

  async function updatePassword(newPassword) {
    if (!supabase) {
      throw new Error('Supabase is not configured. Check your .env.local file.');
    }

    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      throw error;
    }

    // Sign out the temporary recovery session so the user signs in cleanly with their new password.
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setRecoveryStatus('success');
    setRecoveryError('');
    return data;
  }

  function clearPasswordRecovery() {
    setRecoveryStatus('idle');
    setRecoveryError('');
  }

  const value = {
    session,
    user,
    loading,
    isSupabaseConfigured,
    isPasswordRecovery,
    recoveryStatus,
    recoveryError,
    signUp,
    signIn,
    signOut,
    sendPasswordReset,
    updatePassword,
    clearPasswordRecovery,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return context;
}
