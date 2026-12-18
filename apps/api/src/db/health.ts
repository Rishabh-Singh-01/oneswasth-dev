import { getSql } from "./client";

/** `select 1`, bounded so a stuck DB can't hang the health check. */
export async function pingDb(timeoutMs = 3000): Promise<boolean> {
  try {
    await Promise.race([
      getSql()`select 1`,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("db ping timeout")), timeoutMs).unref(),
      ),
    ]);
    return true;
  } catch {
    return false;
  }
}
