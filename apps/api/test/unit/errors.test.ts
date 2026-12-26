import { newId, Problem, ProblemCode } from "@oneswasth/shared";
import { describe, expect, it } from "vitest";
import { buildApp } from "../../src/app";
import { loadApiEnv } from "../../src/config/env";
import { AppError, PROBLEMS } from "../../src/lib/errors";

describe("problem catalog", () => {
  it.each(ProblemCode.options)("%s has an error status and a title", (code) => {
    const { status, title } = PROBLEMS[code];
    expect(status).toBeGreaterThanOrEqual(400);
    expect(status).toBeLessThan(600);
    expect(title.length).toBeGreaterThan(0);
  });

  it("AppError takes its status from the catalog, with an override", () => {
    expect(new AppError("not_found").status).toBe(404);
    expect(new AppError("validation_failed", { detail: "x" }).detail).toBe("x");
    expect(new AppError("validation_failed", { status: 413 }).status).toBe(413);
  });
});

describe("an unreachable database", () => {
  it("answers 503, so the client may try again", async () => {
    const app = await buildApp(
      loadApiEnv({
        APP_ENV: "local",
        LOG_LEVEL: "silent",
        DATABASE_URL_API: "postgres://x:x@127.0.0.1:1/x", // nothing listens there
        SUPABASE_URL: "http://127.0.0.1:1",
        SUPABASE_PUBLISHABLE_KEY: "unit-test-key",
        SUPABASE_STORAGE_PASSWORD: "unit-test-password",
      }),
      {
        verifier: {
          verify: async () => ({ userId: newId(), issuedAt: Math.floor(Date.now() / 1000) }),
        },
      },
    );
    const res = await app.inject({ url: "/v1/me", headers: { authorization: "Bearer x" } });
    await app.close();
    expect(res.statusCode).toBe(503);
    expect(Problem.parse(res.json()).code).toBe("service_unavailable");
  });
});
