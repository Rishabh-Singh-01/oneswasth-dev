import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { assertLocal, bootstrapLocal, LOCAL_ADMIN_URL } from "./lib/local-db";

assertLocal(LOCAL_ADMIN_URL);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sql = postgres(LOCAL_ADMIN_URL, { max: 1, onnotice: () => undefined });
try {
  await sql.unsafe("DROP SCHEMA IF EXISTS app, drizzle, pgboss CASCADE");
  await bootstrapLocal(sql);
} finally {
  await sql.end({ timeout: 5 });
}
execFileSync(process.execPath, ["--env-file-if-exists=.env", "--import", "tsx", "src/migrate.ts"], {
  cwd: root,
  stdio: "inherit",
});
console.log("db reset complete");
