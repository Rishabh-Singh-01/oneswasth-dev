import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { loadMigrateEnv } from "./config/env";

/** Railway pre-deploy / `pnpm db:migrate`. Runtime only: needs drizzle-orm, not drizzle-kit. */
const env = loadMigrateEnv();
const sql = postgres(env.DATABASE_URL_MIGRATE, {
  max: 1,
  prepare: false,
  onnotice: () => undefined,
});

try {
  await migrate(drizzle(sql), {
    // src/ and dist/ both sit one level below apps/api, so this resolves identically in dev and prod.
    migrationsFolder: fileURLToPath(new URL("../db/migrations", import.meta.url)),
    migrationsSchema: "drizzle",
  });
  process.stdout.write("migrations applied\n");
} finally {
  await sql.end({ timeout: 5 });
}
