import { Problem } from "@oneswasth/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type App, buildApp } from "../../src/app";
import { loadApiEnv } from "../../src/config/env";

let app: App;
beforeAll(async () => {
  app = await buildApp(
    loadApiEnv({
      APP_ENV: "local",
      LOG_LEVEL: "silent",
      DATABASE_URL_API: "postgres://x:x@127.0.0.1:1/x",
      SUPABASE_URL: "http://127.0.0.1:1",
      SUPABASE_PUBLISHABLE_KEY: "unit-test-key",
      SUPABASE_STORAGE_PASSWORD: "unit-test-password",
    }),
  );
  app.post("/_t/echo", async (req) => ({ got: req.body }));
  app.get("/_t/echo", async (req) => ({ got: req.query }));
  await app.ready();
});
afterAll(() => app.close());

const post = (payload: object) => app.inject({ method: "POST", url: "/_t/echo", payload });

describe("input guard", () => {
  it("names the field, however deep, and never repeats the value", async () => {
    const res = await post({ rows: [{ note: "fine" }, { note: "secret\u0000" }] });
    expect(res.statusCode).toBe(400);
    const body = Problem.parse(res.json());
    expect(body.code).toBe("validation_failed");
    expect(body.errors?.map((e) => e.path)).toEqual(["rows.1.note"]);
    expect(res.body).not.toContain("secret");
  });

  it("refuses a bad key without repeating it", async () => {
    const res = await post({ outer: { "secret\u0000": 1 } });
    expect(res.statusCode).toBe(400);
    expect(Problem.parse(res.json()).errors?.[0]?.path).toBe("outer");
    expect(res.body).not.toContain("secret");
  });

  it.each(["\ud800", "\udc00", "\udc00\ud800", "a\ud83d"])(
    "refuses broken Unicode %j",
    async (s) => {
      expect((await post({ s })).statusCode).toBe(400);
    },
  );

  it("checks the query string", async () => {
    expect((await app.inject("/_t/echo?q=a%00b")).statusCode).toBe(400);
    expect((await app.inject("/_t/echo?q=ab")).statusCode).toBe(200);
  });

  it("leaves everything else alone: Hindi, emoji, line breaks, numbers, null", async () => {
    const payload = { a: "आशा 👩‍⚕️\n\ttab", b: [1, null, true], c: {} };
    const res = await post(payload);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ got: payload });
  });

  it("does not overflow on a deeply nested body", async () => {
    const depth = 50_000;
    const res = await app.inject({
      method: "POST",
      url: "/_t/echo",
      headers: { "content-type": "application/json" },
      payload: `${"[".repeat(depth)}"\\u0000"${"]".repeat(depth)}`,
    });
    expect(res.statusCode).toBe(400);
  });
});
