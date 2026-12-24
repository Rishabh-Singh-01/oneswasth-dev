import { getSql } from "./client";

const PING_TIMEOUT_MS = 3000;
let running: Promise<boolean> | undefined;

/** `select 1`. Probes that arrive together share one query, so they cannot use up the pool. */
export function pingDb(): Promise<boolean> {
  running ??= ping().finally(() => {
    running = undefined;
  });
  return running;
}

/** Bounded, so a stuck DB can't hang the health check. Never rejects. */
async function ping(): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      getSql()`select 1`,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("db ping timeout")), PING_TIMEOUT_MS);
      }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
