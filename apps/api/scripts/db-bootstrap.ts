import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

/**
 * Local-only logins. CI sets PW_APP_OWNER / PW_APP_API / PW_APP_WORKER to fresh random values
 * on every run. Without them, the local defaults below (matching apps/api/.env.example) are used.
 * Never used outside local.
 */
export const DEV_PASSWORDS: Record<"app_owner" | "app_api" | "app_worker", string> = {
  app_owner: process.env.PW_APP_OWNER || "dev_app_owner_pw",
  app_api: process.env.PW_APP_API || "dev_app_api_pw",
  app_worker: process.env.PW_APP_WORKER || "dev_app_worker_pw",
};

const here = dirname(fileURLToPath(import.meta.url));
export const LOCAL_ADMIN_URL =
  process.env.DATABASE_URL_BOOTSTRAP ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

export function assertLocal(url: string): void {
  const host = new URL(url).hostname;
  if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(host)) {
    throw new Error(`Refusing to run against non-local host "${host}"`);
  }
}

export async function bootstrapLocal(sql: ReturnType<typeof postgres>): Promise<void> {
  await sql.unsafe(readFileSync(resolve(here, "../db/bootstrap/bootstrap.sql"), "utf8"));
  for (const [role, pw] of Object.entries(DEV_PASSWORDS)) {
    await sql.unsafe(`ALTER ROLE ${role} LOGIN PASSWORD '${pw}'`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  assertLocal(LOCAL_ADMIN_URL);
  const sql = postgres(LOCAL_ADMIN_URL, { max: 1, onnotice: () => {} });
  try {
    await bootstrapLocal(sql);
    console.log("bootstrap complete (local dev passwords set)");
  } finally {
    await sql.end({ timeout: 5 });
  }
}
