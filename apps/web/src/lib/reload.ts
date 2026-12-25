const RELOADED_AT_KEY = "oneswasth.reloadedAt";
/** A second failure this soon after a reload means that reloading does not help. */
const RETRY_AFTER_MS = 60_000;

export const reloadPage = (): void => window.location.reload();

/** Whether the app may reload by itself: online, and not already tried a moment ago. */
export function mayAutoReload(now: number): boolean {
  if (!navigator.onLine) {
    return false;
  }
  try {
    const last = Number(sessionStorage.getItem(RELOADED_AT_KEY) ?? 0);
    return now - last > RETRY_AFTER_MS;
  } catch {
    return false; // Without storage there is no way to stop at one.
  }
}

/** Reloads, and remembers it so that it happens once. */
export function autoReload(now: number): void {
  sessionStorage.setItem(RELOADED_AT_KEY, String(now));
  reloadPage();
}
