import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "../config";

const AUTH_STORAGE_KEY = "oneswasth.auth";

let client: SupabaseClient | undefined;

export const isSupabaseConfigured = (): boolean => config.supabase.isConfigured;

/**
 * The browser's Supabase client. It is used ONLY for sign-in, session refresh, sign-out and the
 * live signals (`realtime.ts`), which carry no patient data; all data goes through our API with the
 * access token as a bearer. Created on first use so that pages and tests that never sign in do not
 * need the Supabase settings.
 */
export function getSupabase(): SupabaseClient {
  if (client) {
    return client;
  }
  const { url, publishableKey: key } = config.supabase;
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
