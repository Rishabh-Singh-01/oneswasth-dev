import { describe, expect, it } from "vitest";
import { loadApiEnv, loadCliEnv, loadMigrateEnv } from "../../src/config/env";

const ok = {
  APP_ENV: "local",
  DATABASE_URL_API: "x",
  SUPABASE_URL: "http://127.0.0.1:54321",
  SUPABASE_PUBLISHABLE_KEY: "pk",
  SUPABASE_STORAGE_PASSWORD: "unit-test-password",
};

describe("env", () => {
  it("fails fast listing every problem", () => {
    expect(() => loadApiEnv({ APP_ENV: "nope" })).toThrow(/APP_ENV[\s\S]*DATABASE_URL_API/);
  });
  it("each entrypoint requires only its own DB url", () => {
    expect(() => loadMigrateEnv({ APP_ENV: "local", DATABASE_URL_API: "x" })).toThrow(
      /DATABASE_URL_MIGRATE/,
    );
  });
  it("parses CORS origins and falls back for version", () => {
    const env = loadApiEnv({
      APP_ENV: "staging",
      DATABASE_URL_API: "x",
      SUPABASE_URL: "https://p.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "pk",
      SUPABASE_STORAGE_PASSWORD: "unit-test-password",
      CORS_ORIGINS: "https://a.example, https://b.example",
      RAILWAY_GIT_COMMIT_SHA: "sha1",
    });
    expect(env.CORS_ORIGINS).toEqual(["https://a.example", "https://b.example"]);
    expect(env.version).toBe("sha1");
    expect(env.PORT).toBe(3000);
  });
});

describe("env empty values", () => {
  it("treats empty strings as unset", () => {
    const env = loadApiEnv({ ...ok, GIT_SHA: "", PORT: "" });
    expect(env.version).toBe("dev");
    expect(env.PORT).toBe(3000);
  });
});

describe("env: supabase settings", () => {
  it("the API requires the Supabase URL and publishable key", () => {
    expect(() => loadApiEnv({ APP_ENV: "local", DATABASE_URL_API: "x" })).toThrow(
      /SUPABASE_URL[\s\S]*SUPABASE_PUBLISHABLE_KEY[\s\S]*SUPABASE_STORAGE_PASSWORD/,
    );
    expect(() => loadApiEnv({ ...ok, SUPABASE_URL: "not a url" })).toThrow(/SUPABASE_URL/);
  });
  it("the API does not accept (or need) the secret key", () => {
    expect(loadApiEnv({ ...ok, SUPABASE_SECRET_KEY: "sk" })).not.toHaveProperty(
      "SUPABASE_SECRET_KEY",
    );
  });
  it("the CLI requires the secret key, the API DB url and the Supabase URL", () => {
    const err = (() => {
      try {
        loadCliEnv({ APP_ENV: "local" });
      } catch (e) {
        return String(e);
      }
      return "";
    })();
    for (const key of ["DATABASE_URL_API", "SUPABASE_URL", "SUPABASE_SECRET_KEY"]) {
      expect(err).toContain(key);
    }
    const env = loadCliEnv({ ...ok, SUPABASE_SECRET_KEY: "sk" });
    expect(env.SUPABASE_SECRET_KEY).toBe("sk");
  });
});
