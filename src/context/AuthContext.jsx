import { createContext, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const AuthContext = createContext(null);

function getRedirectUrl() {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return undefined;
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return undefined;
    }

    let isMounted = true;

    // Load any existing persisted session on initial mount.
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted) return;
        if (error) {
          console.error('[FinTrack] Failed to restore session:', error.message);
        }
        setSession(data?.session ?? null);
        setUser(data?.session?.user ?? null);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    // Listen for auth state changes (sign in, sign out, token refresh, password recovery).
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return;

      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);

      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      } else if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
      }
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
        emailRedirectTo: getRedirectUrl(),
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
    setIsPasswordRecovery(false);
  }

  async function sendPasswordReset(email) {
    if (!supabase) {
      throw new Error('Supabase is not configured. Check your .env.local file.');
    }

    const { data, error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: getRedirectUrl(),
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

    setIsPasswordRecovery(false);
    return data;
  }

  function clearPasswordRecovery() {
    setIsPasswordRecovery(false);
  }

  const value = {
    session,
    user,
    loading,
    isSupabaseConfigured,
    isPasswordRecovery,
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
