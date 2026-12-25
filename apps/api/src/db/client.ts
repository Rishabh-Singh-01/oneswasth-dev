import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * ONLY importable from src/db/**, src/app.ts and src/cli/** (the CLI only calls initDb/closeDb;
 * enforced by depcruise: no-db-client-outside-db).
 * Everything else (routes, services, plugins) uses `withClinicTx` or `db/health.ts`.
 */
type Sql = ReturnType<typeof postgres>;
type Db = ReturnType<typeof drizzle<typeof schema>>;

/** A warning the database raised. The text is left out: it can hold row values. */
type DbWarning = { event: "realtime.signal_failed" | "db.warning"; code: string | undefined };

/** `realtime.send` never raises: a failed signal is only this warning. */
const SIGNAL_FAILED = "ErrorSendingBroadcastMessage";

let sql: Sql | undefined;
let db: Db | undefined;

/** Idempotent. `prepare: false` because the API sits behind Supavisor in transaction mode. */
export function initDb(
  url: string,
  opts: { max?: number; onWarning?: (warning: DbWarning) => void } = {},
): void {
  if (sql) {
    return;
  }
  sql = postgres(url, {
    prepare: false,
    max: opts.max ?? 5,
    idle_timeout: 20,
    connect_timeout: 10,
    onnotice: (notice) => {
      if (notice.severity === "WARNING") {
        opts.onWarning?.({
          event: notice.message?.startsWith(SIGNAL_FAILED)
            ? "realtime.signal_failed"
            : "db.warning",
          code: notice.code,
        });
      }
    },
  });
  db = drizzle(sql, { schema });
}

export function getSql(): Sql {
  if (!sql) {
    throw new Error("DB not initialised: call initDb(url) first");
  }
  return sql;
}

export function getDb(): Db {
  if (!db) {
    throw new Error("DB not initialised: call initDb(url) first");
  }
  return db;
}

export async function closeDb(): Promise<void> {
  const current = sql;
  sql = undefined;
  db = undefined;
  await current?.end({ timeout: 5 });
}

export type { Db, Sql };
