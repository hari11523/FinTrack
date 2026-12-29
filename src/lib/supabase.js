import { createClient } from '@supabase/supabase-js';

// Read Supabase configuration from Vite environment variables.
// Only variables prefixed with VITE_ are exposed to the browser bundle.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

const missingVars = [];
if (!supabaseUrl) missingVars.push('VITE_SUPABASE_URL');
if (!supabasePublishableKey) missingVars.push('VITE_SUPABASE_PUBLISHABLE_KEY');

export const isSupabaseConfigured = missingVars.length === 0;

if (!isSupabaseConfigured) {
  console.warn(
    `[FinTrack] Supabase is not configured. Missing environment variable(s): ${missingVars.join(
      ', '
    )}. Add them to .env.local and restart the Vite dev server.`
  );
}

// Initialize the client only when both variables are present so missing
// credentials never crash the existing frontend.
// Use implicit flow so Supabase's default Reset Password email template
// works across different devices and browsers without a PKCE verifier.
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        flowType: 'implicit',
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

// Helper for future database/auth modules that require an active client.
export function getSupabaseClient() {
  if (!supabase) {
    throw new Error(
      `Supabase client is unavailable. Missing environment variable(s): ${missingVars.join(
        ', '
      )}. Please configure .env.local and restart the dev server.`
    );
  }
  return supabase;
}
