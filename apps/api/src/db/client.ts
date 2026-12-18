import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * ONLY importable from src/db/**, src/worker.ts, src/cli/**, src/migrate.ts (enforced by depcruise).
 * Routes/services use `withClinicTx` (or `db/health.ts`), never this module directly.
 */
type Sql = ReturnType<typeof postgres>;
type Db = ReturnType<typeof drizzle<typeof schema>>;

let sql: Sql | undefined;
let db: Db | undefined;

/** Idempotent. `prepare: false` because the API sits behind Supavisor in transaction mode. */
export function initDb(url: string, opts: { max?: number } = {}): void {
  if (sql) return;
  sql = postgres(url, {
    prepare: false,
    max: opts.max ?? 5,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  db = drizzle(sql, { schema });
}

export function getSql(): Sql {
  if (!sql) throw new Error("DB not initialised: call initDb(url) first");
  return sql;
}

export function getDb(): Db {
  if (!db) throw new Error("DB not initialised: call initDb(url) first");
  return db;
}

export async function closeDb(): Promise<void> {
  const current = sql;
  sql = undefined;
  db = undefined;
  await current?.end({ timeout: 5 });
}

export type { Db, Sql };
