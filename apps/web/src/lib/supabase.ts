import { AuthClient, type GoTrueClient } from "@supabase/auth-js";
import type { RealtimeClient } from "@supabase/realtime-js";
import { config } from "../config";

const AUTH_STORAGE_KEY = "oneswasth.auth";

type Supabase = {
  auth: GoTrueClient;
  /** Downloads and connects the live-signals client. Rejects if the download fails; may be retried. */
  loadRealtime: () => Promise<RealtimeClient>;
};

let client: Supabase | undefined;

export const isSupabaseConfigured = (): boolean => config.supabase.isConfigured;

/** The service's address under the project URL, like `createClient` of supabase-js builds it. */
const serviceUrl = (url: string, path: string): URL =>
  new URL(path, url.endsWith("/") ? url : `${url}/`);

async function connectRealtime(auth: GoTrueClient, url: string, key: string) {
  const { RealtimeClient } = await import("@supabase/realtime-js");
  const address = serviceUrl(url, "realtime/v1");
  address.protocol = address.protocol.replace("http", "ws");
  const realtime = new RealtimeClient(address.href, {
    params: { apikey: key },
    accessToken: async () => (await auth.getSession()).data.session?.access_token ?? key,
  });
  // The connection outlives an access token: hand it each new one, and drop it at sign-out.
  // Not awaited: auth-js can deadlock on awaited calls in this callback.
  let current: string | undefined;
  auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") {
      current = undefined;
      void realtime.setAuth();
    } else if (session && session.access_token !== current) {
      current = session.access_token;
      void realtime.setAuth(current);
    }
  });
  return realtime;
}

/**
 * The browser's Supabase client. It is used ONLY for sign-in, session refresh, sign-out and the
 * live signals (`realtime.ts`), which carry no patient data; all data goes through our API with the
 * access token as a bearer. It is put together from the two parts we use, because supabase-js always
 * brings its database, storage and functions clients too (PERF-WEB-1). Created on first use so that
 * pages and tests that never sign in do not need the Supabase settings.
 */
export function getSupabase(): Supabase {
  if (client) {
    return client;
  }
  const { url, publishableKey: key } = config.supabase;
  if (!url || !key) {
    throw new Error("VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY must be set");
  }
  const auth = new AuthClient({
    url: serviceUrl(url, "auth/v1").href,
    headers: { Authorization: `Bearer ${key}`, apikey: key },
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: AUTH_STORAGE_KEY,
  });
  let realtime: Promise<RealtimeClient> | undefined;
  client = {
    auth,
    loadRealtime: () => {
      realtime ??= connectRealtime(auth, url, key).catch((error: unknown) => {
        realtime = undefined;
        throw error;
      });
      return realtime;
    },
  };
  return client;
}
