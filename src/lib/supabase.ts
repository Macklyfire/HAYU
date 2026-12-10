/* ------------------------------------------------------------------ */
/* Supabase client                                                     */
/*                                                                     */
/* Initialized from VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY.        */
/* Authentication is Supabase-only (`supabase.auth.signInWithPassword`); */
/* there are NO hardcoded or env-based fallback credentials. When the  */
/* keys are missing, `supabase` is null and login is unavailable.      */
/* ------------------------------------------------------------------ */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || "").trim().replace(/\/+$/, "");
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();

/** True only when both Supabase env keys are configured. */
export const isSupabaseConfigured: boolean = Boolean(supabaseUrl && supabaseAnonKey);

export const SUPABASE_URL = supabaseUrl;
export const SUPABASE_ANON_KEY = supabaseAnonKey;

/**
 * Shared Supabase client, or null when Supabase is not configured.
 * Session is persisted so staff stay logged in across reloads.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

/** Convenience accessor (null-safe). */
export const getSupabase = (): SupabaseClient | null => supabase;

/**
 * A throwaway client used by the Engineer (Admin) to create new staff
 * accounts WITHOUT hijacking the admin's own session: signUp on the
 * main client would otherwise log the admin out and in as the new user.
 */
export const createSecondarySupabaseClient = (): SupabaseClient | null => {
  if (!isSupabaseConfigured) return null;
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: `golanjor-staff-creator-${Date.now()}`,
    },
  });
};
