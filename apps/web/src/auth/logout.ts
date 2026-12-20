import type { QueryClient } from "@tanstack/react-query";

export type LogoutReason = "expired" | "deactivated";

const APP_PREFIX = "oneswasth.";
/** Survives sign-out: the language is a device preference, not account data. */
const KEEP = new Set(["oneswasth.lang"]);

export type LogoutDeps = {
  signOut: () => Promise<unknown>;
  queryClient: QueryClient;
  storages: Storage[];
  navigate: (to: string, opts?: { replace?: boolean }) => void;
};

/** The login URL for a sign-out, carrying the reason the login page explains. */
export const loginPath = (reason?: LogoutReason): string =>
  reason ? `/login?reason=${reason}` : "/login";

function clearAppStorage(storage: Storage): void {
  for (let i = storage.length - 1; i >= 0; i--) {
    const key = storage.key(i);
    if (key?.startsWith(APP_PREFIX) && !KEEP.has(key)) {
      storage.removeItem(key);
    }
  }
}

let inFlight: Promise<void> | null = null;

/**
 * Why this device was last signed out. Signing out also flips the session state, which makes the
 * route gate redirect to /login on its own; both redirects must land on the same URL, so the gate
 * asks for it here. Cleared when the user starts a new sign-in.
 */
let pendingReason: LogoutReason | undefined;
export const currentLogoutPath = (): string => loginPath(pendingReason);
export const clearLogoutReason = (): void => {
  pendingReason = undefined;
};

/**
 * Signs out this device: stop in-flight requests, end the Supabase session, empty the query
 * cache (it holds clinic data), remove every `oneswasth.*` storage key except the language, then
 * go to the login page. Safe to call many times at once (several failing requests can each ask).
 */
export function performLogout(deps: LogoutDeps, reason?: LogoutReason): Promise<void> {
  if (inFlight) {
    return inFlight;
  }
  pendingReason = reason;
  inFlight = (async () => {
    try {
      await deps.queryClient.cancelQueries();
      await deps.signOut().catch(() => undefined); // local sign-out; storage is cleared regardless
      deps.queryClient.clear();
      for (const s of deps.storages) {
        clearAppStorage(s);
      }
      deps.navigate(loginPath(reason), { replace: true });
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}
