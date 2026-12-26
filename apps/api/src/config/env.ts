import { AppEnv } from "@oneswasth/shared";
import { z } from "zod";

const csv = z
  .string()
  .default("")
  .transform((v) =>
    v
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );

const base = z.object({
  APP_ENV: AppEnv,
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default("::"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  SUPABASE_URL: z.url().optional(),
  /**
   * How many reverse-proxy hops in front of the API we trust for `X-Forwarded-For` (Railway's edge
   * is 1; local dev has none). Only the last N entries are trusted, so a client cannot choose its
   * own `req.ip` and walk around the rate limit.
   */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(1),
  CORS_ORIGINS: csv,
  CORS_ORIGIN_PATTERN: z
    .string()
    .optional()
    .refine((v) => {
      if (!v) {
        return true;
      }
      try {
        new RegExp(v);
        return true;
      } catch {
        return false;
      }
    }, "must be a valid regular expression"),
  GIT_SHA: z.string().optional(),
  RAILWAY_GIT_COMMIT_SHA: z.string().optional(),
});

const dbUrl = z.string().min(1);

// Each entrypoint requires only the DB URL it uses (least privilege per process).
// The API verifies tokens against the project's JWKS and calls GoTrue with the publishable key.
// It never holds the secret (service-role) key; that is CLI-only (see the P1 plan).
const apiSchema = base.extend({
  DATABASE_URL_API: dbUrl,
  SUPABASE_URL: z.url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  /** Of the account that may only add and read document files (`cli storage:setup`). */
  SUPABASE_STORAGE_PASSWORD: z.string().min(1),
});
// The admin CLI runs from a laptop: app_api DB access plus the secret key for GoTrue admin calls.
const cliSchema = base.extend({
  DATABASE_URL_API: dbUrl,
  SUPABASE_URL: z.url(),
  SUPABASE_SECRET_KEY: z.string().min(1),
  /** Only `storage:setup` needs it: the password it gives the API's Storage account. */
  SUPABASE_STORAGE_PASSWORD: z.string().min(1).optional(),
});
/** `db:ping` needs only the API's DB URL, not the Supabase settings the other loaders require. */
const apiDbSchema = z.object({ DATABASE_URL_API: dbUrl });
const workerSchema = base.extend({ DATABASE_URL_WORKER: dbUrl });
const migrateSchema = base.extend({ DATABASE_URL_MIGRATE: dbUrl });

export type CliEnv = ReturnType<typeof loadCliEnv>;
export type ApiEnv = ReturnType<typeof withVersion<z.infer<typeof apiSchema>>>;

function withVersion<
  T extends { GIT_SHA?: string | undefined; RAILWAY_GIT_COMMIT_SHA?: string | undefined },
>(e: T) {
  return { ...e, version: e.GIT_SHA ?? e.RAILWAY_GIT_COMMIT_SHA ?? "dev" };
}

function parse<S extends z.ZodType>(schema: S, source: NodeJS.ProcessEnv): z.infer<S> {
  // Empty strings (e.g. `GIT_SHA=` in a .env file) count as unset.
  const cleaned = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ""));
  const result = schema.safeParse(cleaned);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join("\n")}`);
  }
  return result.data;
}

export const loadApiEnv = (source: NodeJS.ProcessEnv = process.env) =>
  withVersion(parse(apiSchema, source));
export const loadCliEnv = (source: NodeJS.ProcessEnv = process.env) =>
  withVersion(parse(cliSchema, source));
export const loadApiDbEnv = (source: NodeJS.ProcessEnv = process.env) => parse(apiDbSchema, source);
export const loadWorkerEnv = (source: NodeJS.ProcessEnv = process.env) =>
  withVersion(parse(workerSchema, source));
export const loadMigrateEnv = (source: NodeJS.ProcessEnv = process.env) =>
  withVersion(parse(migrateSchema, source));
