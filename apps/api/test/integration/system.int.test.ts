import { HelloResponse, Problem } from "@oneswasth/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { type App, buildApp } from "../../src/app";
import { loadApiEnv } from "../../src/config/env";
import { URLS } from "./env";

let app: App;

beforeAll(async () => {
  app = await buildApp(
    loadApiEnv({
      APP_ENV: "local",
      LOG_LEVEL: "silent",
      DATABASE_URL_API: URLS.api,
      SUPABASE_URL: URLS.supabaseUrl,
      SUPABASE_PUBLISHABLE_KEY: "int-test-key",
      GIT_SHA: "int-test",
    }),
  );
  app.get(
    "/_t/validate",
    { schema: { querystring: z.object({ n: z.coerce.number().int() }) } },
    async () => ({ ok: true }),
  );
  await app.ready();
});
afterAll(() => app.close());

describe("system endpoints (real DB)", () => {
  it("GET /health -> 200, db ok", async () => {
    const res = await app.inject("/health");
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok", db: "ok", version: "int-test" });
  });

  it("GET /v1/hello matches HelloResponse and echoes a provided request id", async () => {
    const res = await app.inject({ url: "/v1/hello", headers: { "x-request-id": "req-int-1" } });
    expect(res.statusCode).toBe(200);
    expect(HelloResponse.parse(res.json()).version).toBe("int-test");
    expect(res.headers["x-request-id"]).toBe("req-int-1");
  });

  it("generates a request id when none is provided", async () => {
    const res = await app.inject("/v1/hello");
    expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("unknown route -> 404 problem+json not_found", async () => {
    const res = await app.inject("/v1/nope");
    expect(res.statusCode).toBe(404);
    expect(res.headers["content-type"]).toContain("application/problem+json");
    expect(Problem.parse(res.json()).code).toBe("not_found");
  });

  it("bad query -> 400 validation_failed with errors[]", async () => {
    const res = await app.inject("/_t/validate?n=abc");
    expect(res.statusCode).toBe(400);
    const body = Problem.parse(res.json());
    expect(body.code).toBe("validation_failed");
    expect(body.errors?.length).toBeGreaterThan(0);
  });
});
