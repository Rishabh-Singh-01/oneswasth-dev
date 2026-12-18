import { describe, expect, it } from "vitest";
import { loadApiEnv, loadMigrateEnv } from "../../src/config/env";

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
    const env = loadApiEnv({ APP_ENV: "local", DATABASE_URL_API: "x", GIT_SHA: "", PORT: "" });
    expect(env.version).toBe("dev");
    expect(env.PORT).toBe(3000);
  });
});
