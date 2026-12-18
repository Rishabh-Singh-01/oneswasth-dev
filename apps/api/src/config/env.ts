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
  APP_ENV: z.enum(["local", "staging", "prod"]),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default("::"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  SUPABASE_URL: z.url().optional(),
  CORS_ORIGINS: csv,
  CORS_ORIGIN_PATTERN: z
    .string()
    .optional()
    .refine((v) => {
      if (!v) return true;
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
const apiSchema = base.extend({ DATABASE_URL_API: dbUrl });
const workerSchema = base.extend({ DATABASE_URL_WORKER: dbUrl });
const migrateSchema = base.extend({ DATABASE_URL_MIGRATE: dbUrl });

export type ApiEnv = ReturnType<typeof withVersion<z.infer<typeof apiSchema>>>;
export type WorkerEnv = ReturnType<typeof withVersion<z.infer<typeof workerSchema>>>;
export type MigrateEnv = ReturnType<typeof withVersion<z.infer<typeof migrateSchema>>>;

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
export const loadWorkerEnv = (source: NodeJS.ProcessEnv = process.env) =>
  withVersion(parse(workerSchema, source));
export const loadMigrateEnv = (source: NodeJS.ProcessEnv = process.env) =>
  withVersion(parse(migrateSchema, source));
