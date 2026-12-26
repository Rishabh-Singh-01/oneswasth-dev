import { Writable } from "node:stream";
import { DrizzleQueryError } from "drizzle-orm";
import Fastify from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { type App, buildApp } from "../../src/app";
import { loadApiEnv } from "../../src/config/env";
import { loggerOptions } from "../../src/lib/logger";

/** The limit in `AddNoteRequest`. */
const NOTE_CHARS = 5000;

const apps: Array<{ close(): Promise<unknown> }> = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

async function build(extra: Record<string, string> = {}): Promise<App> {
  const env = loadApiEnv({
    APP_ENV: "local",
    LOG_LEVEL: "silent",
    DATABASE_URL_API: "postgres://x:x@127.0.0.1:1/x",
    SUPABASE_URL: "http://127.0.0.1:1",
    SUPABASE_PUBLISHABLE_KEY: "unit-test-key",
    SUPABASE_STORAGE_PASSWORD: "unit-test-password",
    ...extra,
  });
  const app = await buildApp(env);
  app.get("/_t/ip", async (req) => ({ ip: req.ip }));
  apps.push(app);
  return app;
}

const ipOf = async (app: App, xff: string) =>
  (
    await app.inject({
      url: "/_t/ip",
      remoteAddress: "10.0.0.1",
      headers: { "x-forwarded-for": xff },
    })
  ).json().ip;

describe("TRUST_PROXY_HOPS", () => {
  it("defaults to one hop: req.ip is the right-most forwarded address", async () => {
    const app = await build();
    expect(await ipOf(app, "1.1.1.1, 2.2.2.2")).toBe("2.2.2.2");
  });

  it("0 ignores X-Forwarded-For and uses the socket address", async () => {
    const app = await build({ TRUST_PROXY_HOPS: "0" });
    expect(await ipOf(app, "1.1.1.1, 2.2.2.2")).toBe("10.0.0.1");
  });

  it("rotating spoofed left-most entries does not reset the rate-limit bucket", async () => {
    const app = await build();
    let last = 200;
    for (let i = 0; i < 305; i++) {
      const res = await app.inject({
        url: "/_t/ip",
        remoteAddress: "10.0.0.1",
        headers: { "x-forwarded-for": `9.9.${i % 250}.${i % 7}, 2.2.2.2` },
      });
      last = res.statusCode;
    }
    expect(last).toBe(429);
  });
});

describe("CORS", () => {
  const pattern = String.raw`https://[a-z0-9-]+\.oneswasth-web\.pages\.dev`; // no ^…$ on purpose
  const preflight = (app: App, origin: string) =>
    app.inject({
      method: "OPTIONS",
      url: "/health",
      headers: { origin, "access-control-request-method": "GET" },
    });

  it("allows an origin that fully matches the pattern", async () => {
    const app = await build({ CORS_ORIGIN_PATTERN: pattern });
    const res = await preflight(app, "https://pr-7.oneswasth-web.pages.dev");
    expect(res.headers["access-control-allow-origin"]).toBe("https://pr-7.oneswasth-web.pages.dev");
  });

  it("rejects a suffix attack even when the pattern is not anchored", async () => {
    const app = await build({ CORS_ORIGIN_PATTERN: pattern });
    for (const origin of [
      "https://x.oneswasth-web.pages.dev.evil.com",
      "https://evil.com/https://x.oneswasth-web.pages.dev",
    ]) {
      const res = await preflight(app, origin);
      expect(res.headers["access-control-allow-origin"]).toBeUndefined();
    }
  });

  it("lets a browser send PATCH: the preflight allows every method the API uses", async () => {
    // Without `methods`, @fastify/cors answers GET, HEAD, POST and the browser blocks each PATCH
    // (a profile save, a settings save) before it is sent. `inject` has no browser to notice.
    const app = await build({ CORS_ORIGINS: "https://a.example" });
    const res = await app.inject({
      method: "OPTIONS",
      url: "/v1/clinic",
      headers: {
        origin: "https://a.example",
        "access-control-request-method": "PATCH",
        "access-control-request-headers": "authorization,content-type",
      },
    });
    const allowed = String(res.headers["access-control-allow-methods"]).split(/,\s*/);
    expect(allowed).toEqual(expect.arrayContaining(["GET", "HEAD", "POST", "PATCH"]));
  });

  it("lets the browser remember a preflight, so it does not ask before every call", async () => {
    const app = await build({ CORS_ORIGINS: "https://a.example" });
    const res = await preflight(app, "https://a.example");
    expect(res.headers["access-control-max-age"]).toBe("7200");
  });

  it("never sends Access-Control-Allow-Credentials", async () => {
    const app = await build({ CORS_ORIGINS: "https://a.example" });
    const res = await preflight(app, "https://a.example");
    expect(res.headers["access-control-allow-origin"]).toBe("https://a.example");
    expect(res.headers["access-control-allow-credentials"]).toBeUndefined();
  });
});

describe("responses", () => {
  it("are never kept by the browser, whatever the outcome (shared reception PCs)", async () => {
    const app = await build();
    for (const url of ["/_t/ip", "/v1/me", "/nowhere"]) {
      expect((await app.inject(url)).headers["cache-control"]).toBe("no-store");
    }
  });
});

describe("request bodies", () => {
  it("over 128 KiB are refused; the longest note fits however it is escaped", async () => {
    const app = await build();
    app.post("/_t/body", async () => ({ ok: true }));
    const post = (payload: string) =>
      app.inject({
        method: "POST",
        url: "/_t/body",
        headers: { "content-type": "application/json" },
        payload,
      });
    const note = JSON.stringify({ body: "\u0001".repeat(NOTE_CHARS) });
    expect((await post(note)).statusCode).toBe(200);
    expect((await post(JSON.stringify({ body: "x".repeat(129 * 1024) }))).statusCode).toBe(413);
  });
});

describe("request logs", () => {
  it("never contain the query string", async () => {
    const lines: string[] = [];
    const stream = new Writable({
      write(chunk, _enc, cb) {
        lines.push(String(chunk));
        cb();
      },
    });
    const app = Fastify({ logger: { ...loggerOptions("info"), stream } });
    app.get("/v1/x", async () => ({ ok: true }));
    await app.inject("/v1/x?q=Sharma&mobile=9876543210");
    await app.close();
    const out = lines.join("");
    expect(out).toContain("/v1/x");
    expect(out).not.toMatch(/Sharma|9876543210|\?q=/);
  });

  it("a failed query is logged without its values (names, mobiles)", async () => {
    const lines: string[] = [];
    const stream = new Writable({
      write(chunk, _enc, cb) {
        lines.push(String(chunk));
        cb();
      },
    });
    const app = Fastify({ logger: { ...loggerOptions("info"), stream } });
    const pg = Object.assign(new Error('duplicate key value violates "patients_x_key"'), {
      severity: "ERROR",
      code: "23505",
      detail: "Key (mobile_e164)=(+919876543210) already exists.",
      constraint_name: "patients_x_key",
    });
    const query = "insert into patients (full_name) values ($1)";
    app.get("/fail", async (req) => {
      req.log.error({ err: new DrizzleQueryError(query, ["Asha Sharma"], pg) }, "unhandled error");
      return null;
    });
    await app.inject("/fail");
    await app.close();
    const out = lines.join("");
    expect(out).toContain("23505");
    expect(out).toContain("patients_x_key");
    expect(out).toContain("insert into patients");
    expect(out).not.toMatch(/Sharma|9876543210/);
  });
});
