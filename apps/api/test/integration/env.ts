import { resolve } from "node:path";
import { DEV_PASSWORDS, LOCAL_ADMIN_URL } from "../../scripts/lib/local-db";

// Pick up apps/api/.env (it never overrides variables that are already set; CI sets its own).
try {
  process.loadEnvFile(resolve(import.meta.dirname, "../../.env"));
} catch {
  // no .env file: rely on the environment
}

const requireEnv = (name: string): string => {
  const v = process.env[name];
  if (!v) {
    throw new Error(
      `${name} is not set. Copy apps/api/.env.example to apps/api/.env and fill it from \`supabase status -o env\`.`,
    );
  }
  return v;
};

const LOCAL_DB = "127.0.0.1:54322/postgres";
const localUrl = (role: keyof typeof DEV_PASSWORDS) =>
  `postgres://${role}:${encodeURIComponent(DEV_PASSWORDS[role])}@${LOCAL_DB}`;

/** Local-stack defaults (match apps/api/.env.example). Integration tests only run against local. */
export const URLS = {
  api: process.env.DATABASE_URL_API ?? localUrl("app_api"),
  worker: process.env.DATABASE_URL_WORKER ?? localUrl("app_worker"),
  owner: process.env.DATABASE_URL_MIGRATE ?? localUrl("app_owner"),
  admin: LOCAL_ADMIN_URL,
  supabaseUrl: process.env.SUPABASE_URL ?? "http://127.0.0.1:54321",
  // The local stack's keys: from apps/api/.env or the environment (`supabase status -o env`).
  publishableKey: requireEnv("SUPABASE_PUBLISHABLE_KEY"),
  secretKey: requireEnv("SUPABASE_SECRET_KEY"),
  // The global setup gives the local storage account this password (the one in .env.example).
  storagePassword: process.env.SUPABASE_STORAGE_PASSWORD || "dev_storage_account_pw1",
};
