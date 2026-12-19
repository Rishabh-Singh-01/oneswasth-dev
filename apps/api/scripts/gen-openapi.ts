import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildApp } from "../src/app";
import { loadApiEnv } from "../src/config/env";

// Spec generation needs no live DB (the pool is lazy), only a syntactically valid config.
const env = loadApiEnv({
  APP_ENV: "local",
  LOG_LEVEL: "silent",
  DATABASE_URL_API: "postgres://unused:unused@127.0.0.1:1/unused",
  SUPABASE_URL: "http://127.0.0.1:1",
  SUPABASE_PUBLISHABLE_KEY: "unused",
});

const sortKeys = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(sortKeys)
    : v && typeof v === "object"
      ? Object.fromEntries(
          Object.entries(v)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, x]) => [k, sortKeys(x)]),
        )
      : v;

const app = await buildApp(env);
await app.ready();
const out = resolve(dirname(fileURLToPath(import.meta.url)), "../openapi.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(sortKeys(app.swagger()), null, 2)}\n`);
await app.close();
console.log(`wrote ${out}`);
