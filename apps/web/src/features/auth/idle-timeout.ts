/** Signs a device out after 2 hours without the user doing anything (ADR §2, shared-PC clinics). */
export const IDLE_LIMIT_MS = 2 * 60 * 60 * 1000;
export const ACTIVITY_KEY = "oneswasth.lastActivity";
const WRITE_THROTTLE_MS = 30_000;
const CHECK_EVERY_MS = 60_000;
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "touchstart"] as const;

type Clock = () => number;

export function touchActivity(storage: Storage, now: number): void {
  try {
    storage.setItem(ACTIVITY_KEY, String(now));
  } catch {
    // storage unavailable: the in-memory timer in this tab still works
  }
}

/** True when the last recorded activity is older than the limit. No record means "not expired". */
export function isIdleExpired(storage: Storage, now: number, limit = IDLE_LIMIT_MS): boolean {
  let raw: string | null = null;
  try {
    raw = storage.getItem(ACTIVITY_KEY);
  } catch {
    return false;
  }
  const last = Number(raw);
  return raw !== null && Number.isFinite(last) && now - last > limit;
}

export type IdleOptions = {
  onExpired: () => void;
  storage?: Storage;
  target?: Window;
  now?: Clock;
  limit?: number;
};

/**
 * Counts only what the user does (pointer, keyboard, touch). Polling, realtime and refetches do
 * not count, and neither does switching tabs. The last activity lives in localStorage so every
 * tab shares one clock: activity in any tab keeps all of them signed in. Returns a stop function.
 */
export function startIdleMonitor({
  onExpired,
  storage = localStorage,
  target = window,
  now = Date.now,
  limit = IDLE_LIMIT_MS,
}: IdleOptions): () => void {
  let lastWrite = 0;
  const record = () => {
    const t = now();
    if (t - lastWrite < WRITE_THROTTLE_MS) {
      return;
    }
    lastWrite = t;
    touchActivity(storage, t);
  };
  const check = () => {
    if (isIdleExpired(storage, now(), limit)) {
      onExpired();
    }
  };

  // Upgrade case: a session exists but no activity was ever recorded. Start the clock now.
  if (storage.getItem(ACTIVITY_KEY) === null) {
    record();
  }

  for (const e of ACTIVITY_EVENTS) {
    target.addEventListener(e, record, { passive: true });
  }
  target.addEventListener("focus", check);
  const timer = setInterval(check, CHECK_EVERY_MS);
  return () => {
    for (const e of ACTIVITY_EVENTS) {
      target.removeEventListener(e, record);
    }
    target.removeEventListener("focus", check);
    clearInterval(timer);
  };
}
