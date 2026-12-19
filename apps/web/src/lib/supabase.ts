import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const AUTH_STORAGE_KEY = "oneswasth.auth";

let client: SupabaseClient | undefined;

export const isSupabaseConfigured = (): boolean =>
  Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);

/**
 * The browser's Supabase client. It is used ONLY for sign-in, session refresh and sign-out; all
 * data goes through our API with the access token as a bearer. Created on first use so that
 * pages and tests that never sign in do not need the Supabase settings.
 */
export function getSupabase(): SupabaseClient {
  if (client) return client;
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY must be set");
  }
  client = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: AUTH_STORAGE_KEY,
    },
  });
  return client;
}
