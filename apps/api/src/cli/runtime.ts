import { newId } from "@oneswasth/shared";
import { type CliEnv, loadCliEnv } from "../config/env";
import { closeDb, initDb } from "../db/client";
import { createAuthClient } from "../lib/supabase-auth";
import { createPlatform, type Platform, PlatformError } from "../modules/platform";
import { confirmTarget } from "./confirm";

/**
 * Runs one CLI command: loads env, confirms the target for mutating commands, opens the DB as
 * `app_api`, builds the platform services with a per-run request id (stored on audit rows), and
 * turns errors into a message and a non-zero exit code. Stack traces never reach the terminal.
 */
export async function runCommand(
  opts: { mutating: boolean; yes?: boolean | undefined },
  fn: (platform: Platform, env: CliEnv) => Promise<void>,
): Promise<void> {
  try {
    const env = loadCliEnv();
    if (opts.mutating) {
      await confirmTarget(env, opts.yes);
    }
    initDb(env.DATABASE_URL_API, { max: 2 });
    const auth = createAuthClient({ url: env.SUPABASE_URL, secretKey: env.SUPABASE_SECRET_KEY });
    const platform = createPlatform({ auth: auth.admin, requestId: `cli-${newId()}` });
    try {
      await fn(platform, env);
    } finally {
      await closeDb();
    }
  } catch (err) {
    console.error(`error: ${err instanceof Error ? err.message : "unexpected failure"}`);
    // 2 = the DB change committed but a follow-up step failed (re-run is safe); 1 = nothing done.
    process.exitCode = err instanceof PlatformError && err.kind === "partial" ? 2 : 1;
  }
}
