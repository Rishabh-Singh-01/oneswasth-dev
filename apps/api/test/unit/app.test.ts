import { Problem } from "@oneswasth/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { type App, buildApp } from "../../src/app";
import { loadApiEnv } from "../../src/config/env";
import { AppError } from "../../src/lib/errors";
import { AuthApiError } from "../../src/lib/supabase-auth";

let app: App;
const pg = (code: string) =>
  new Error("Failed query: secret internal detail", {
    cause: Object.assign(new Error("db"), { code }),
  });
const dependencyErrors: Record<string, Error> = {
  statementTimeout: pg("57014"),
  lockTimeout: pg("55P03"),
  authUnreachable: new AuthApiError("network_error", 0, "secret internal detail"),
  authDown: new AuthApiError("unknown_error", 502, "secret internal detail"),
  authRefused: new AuthApiError("bad_jwt", 403, "secret internal detail"),
  authMisconfigured: new AuthApiError("missing_key", 0, "secret internal detail"),
  otherDbError: pg("23514"),
};

beforeAll(async () => {
  const env = loadApiEnv({
    APP_ENV: "local",
    LOG_LEVEL: "silent",
    // Unreachable on purpose: unit tests must not need a DB.
    DATABASE_URL_API: "postgres://x:x@127.0.0.1:1/x",
    SUPABASE_URL: "http://127.0.0.1:1",
    SUPABASE_PUBLISHABLE_KEY: "unit-test-key",
    SUPABASE_STORAGE_PASSWORD: "unit-test-password",
    GIT_SHA: "abc123",
  });
  app = await buildApp(env);
  app.get(
    "/_t/validate",
    { schema: { querystring: z.object({ n: z.coerce.number().int() }) } },
    async () => ({
      ok: true,
    }),
  );
  app.get("/_t/app-error", async () => {
    throw new AppError("stale_version", { detail: "changed elsewhere" });
  });
  app.get("/_t/boom", async () => {
    throw new Error("secret internal detail");
  });
  app.get("/_t/dependency/:kind", async (req) => {
    throw dependencyErrors[(req.params as { kind: string }).kind];
  });
  await app.ready();
});
afterAll(() => app.close());

describe("system", () => {
  it("GET /health is 503 with db: down when the DB is unreachable", async () => {
    const res = await app.inject("/health");
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ status: "degraded", db: "down", version: "abc123" });
  });
});

describe("request id", () => {
  it("echoes a well-formed inbound id", async () => {
    const res = await app.inject({ url: "/health", headers: { "x-request-id": "req-123" } });
    expect(res.headers["x-request-id"]).toBe("req-123");
  });
  it("generates a UUIDv7 when absent or malformed", async () => {
    for (const headers of [{}, { "x-request-id": "bad id\twith spaces" }]) {
      const res = await app.inject({ url: "/health", headers });
      expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
      expect(String(res.headers["x-request-id"])[14]).toBe("7");
    }
  });
});

describe("problem+json", () => {
  it("unknown route -> 404 not_found", async () => {
    const res = await app.inject("/nope");
    expect(res.statusCode).toBe(404);
    expect(res.headers["content-type"]).toContain("application/problem+json");
    expect(Problem.parse(res.json()).code).toBe("not_found");
  });
  it("bad query -> 400 validation_failed with errors[]", async () => {
    const res = await app.inject("/_t/validate?n=abc");
    expect(res.statusCode).toBe(400);
    const body = Problem.parse(res.json());
    expect(body.code).toBe("validation_failed");
    expect(body.errors?.[0]?.path).toBe("n");
  });
  it("AppError -> its code and status", async () => {
    const res = await app.inject("/_t/app-error");
    expect(res.statusCode).toBe(409);
    expect(Problem.parse(res.json())).toMatchObject({
      code: "stale_version",
      detail: "changed elsewhere",
    });
  });
  it("unknown error -> 500 internal_error without leaking details", async () => {
    const res = await app.inject("/_t/boom");
    expect(res.statusCode).toBe(500);
    expect(Problem.parse(res.json()).code).toBe("internal_error");
    expect(res.body).not.toContain("secret internal detail");
  });
  it.each([
    ["statementTimeout", 503, "service_unavailable"],
    ["lockTimeout", 503, "service_unavailable"],
    ["authUnreachable", 503, "service_unavailable"],
    ["authDown", 503, "service_unavailable"],
    ["authRefused", 500, "internal_error"],
    ["authMisconfigured", 500, "internal_error"],
    ["otherDbError", 500, "internal_error"],
  ])("%s -> %i without leaking details", async (kind, status, code) => {
    const res = await app.inject(`/_t/dependency/${kind}`);
    expect(res.statusCode).toBe(status);
    expect(Problem.parse(res.json()).code).toBe(code);
    expect(res.body).not.toContain("secret internal detail");
  });
});
