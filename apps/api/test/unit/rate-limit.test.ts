import { newId, Problem } from "@oneswasth/shared";
import type { RouteOptions } from "fastify";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { type App, buildApp } from "../../src/app";
import { loadApiEnv } from "../../src/config/env";
import * as health from "../../src/db/health";
import { InvalidTokenError } from "../../src/lib/jwt";
import { AS_YOU_TYPE } from "../../src/modules/patients/patients.search";
import { anyRole } from "../../src/plugins/auth";
import { perUserLimit } from "../../src/plugins/rate-limit";

/** Each user's id is also their token. */
const USERS = Array.from({ length: 5 }, newId);
const TYPING = "/v1/_t/typing";
const DEFAULTED = "/v1/_t/defaulted";
let app: App;
const routes: RouteOptions[] = [];

beforeAll(async () => {
  vi.spyOn(health, "pingDb").mockResolvedValue(true);
  app = await buildApp(
    loadApiEnv({
      APP_ENV: "local",
      LOG_LEVEL: "silent",
      DATABASE_URL_API: "postgres://x:x@127.0.0.1:1/x",
      SUPABASE_URL: "http://127.0.0.1:1",
      SUPABASE_PUBLISHABLE_KEY: "unit-test-key",
      SUPABASE_STORAGE_PASSWORD: "unit-test-password",
      TRUST_PROXY_HOPS: "0",
    }),
    {
      onRoute: (r) => routes.push(r),
      verifier: {
        verify: async (t: string) => {
          if (!USERS.includes(t)) {
            throw new InvalidTokenError("bad");
          }
          return { userId: t, issuedAt: Math.floor(Date.now() / 1000) };
        },
      },
      loadAuth: async (id) => ({
        user: {
          id,
          fullName: "T",
          mobileE164: "+919876543210",
          email: null,
          status: "active",
          mustChangePassword: false,
          preferredLanguage: "en",
          tokensValidAfter: null,
        },
        clinic: {
          id: newId(),
          code: "t",
          name: "T",
          timezone: "Asia/Kolkata",
          subscriptionStatus: "active",
          suspendedAt: null,
        },
        roles: ["receptionist"],
      }),
    },
  );
  app.post(
    TYPING,
    { config: { access: anyRole, rateLimit: perUserLimit(AS_YOU_TYPE) } },
    async () => ({ ok: true }),
  );
  for (const url of [DEFAULTED, `${DEFAULTED}-2`]) {
    app.get(url, { config: { access: anyRole } }, async () => ({ ok: true }));
  }
  await app.ready();
});
afterAll(async () => {
  await app.close();
  vi.restoreAllMocks();
});

const search = (ip: string, token = "bad", url = "/v1/patients/search") =>
  app.inject({
    method: "POST",
    url,
    remoteAddress: ip,
    headers: { authorization: `Bearer ${token}` },
    payload: {},
  });

describe("a per-user limit", () => {
  it("lets a whole reception type at full speed from one address, but no single user more", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < AS_YOU_TYPE; i++) {
      for (const user of USERS.slice(0, 4)) {
        statuses.push((await search("10.3.0.1", user, TYPING)).statusCode);
      }
    }
    expect(new Set(statuses)).toEqual(new Set([200]));
    expect((await search("10.3.0.1", USERS[0], TYPING)).statusCode).toBe(429);
    expect((await search("10.3.0.1", USERS[4], TYPING)).statusCode).toBe(200);
  });
});

/** Every registered route that needs a signed-in user, ready to call. */
const signedIn = () =>
  routes
    .filter((r) => r.config?.access && r.config.access !== "public")
    .map((r) => ({
      method: String(r.method) as "GET" | "POST" | "PATCH" | "HEAD",
      url: r.url.replaceAll(/:\w+/g, newId()),
    }));
const as = (ip: string, token: string) => ({
  remoteAddress: ip,
  headers: { authorization: `Bearer ${token}` },
});

describe("the default limit of signed-in routes", () => {
  it("counts per user: a colleague at the same address is not held up", async () => {
    const url = DEFAULTED;
    const statuses: number[] = [];
    for (let i = 0; i < 300; i++) {
      statuses.push((await app.inject({ url, ...as("10.4.0.1", USERS[0] ?? "") })).statusCode);
    }
    expect(new Set(statuses)).toEqual(new Set([200]));
    const blocked = await app.inject({ url, ...as("10.4.0.1", USERS[0] ?? "") });
    expect(blocked.statusCode).toBe(429);
    expect(Problem.parse(blocked.json()).code).toBe("rate_limited");
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
    expect((await app.inject({ url, ...as("10.4.0.1", USERS[1] ?? "") })).statusCode).toBe(200);
    // One count for all of them: another route is used up too.
    const other = await app.inject({ url: `${DEFAULTED}-2`, ...as("10.4.0.2", USERS[0] ?? "") });
    expect(other.statusCode).toBe(429);
  });
});

describe("the per-address ceiling on signed-in routes", () => {
  it("stops a flood of bad tokens before they are verified, on every one of them", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 1200; i++) {
      const url = i % 2 ? "/v1/patients/search" : "/v1/me/password";
      statuses.push((await search("10.1.0.1", "bad", url)).statusCode);
    }
    expect(new Set(statuses)).toEqual(new Set([401]));
    const blocked = await search("10.1.0.1");
    expect(blocked.statusCode).toBe(429);
    expect(Problem.parse(blocked.json()).code).toBe("rate_limited");
    expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
    expect((await search("10.1.0.2")).statusCode).toBe(401);
    const all = signedIn();
    expect(all.length).toBeGreaterThan(40);
    for (const { method, url } of all) {
      const res = await app.inject({ method, url, ...as("10.1.0.1", "bad") });
      expect(`${method} ${url} ${res.statusCode}`).toBe(`${method} ${url} 429`);
    }
  });
});

describe("GET /health", () => {
  it("is limited per address", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 61; i++) {
      statuses.push((await app.inject({ url: "/health", remoteAddress: "10.2.0.1" })).statusCode);
    }
    expect(statuses.slice(0, 60).every((s) => s === 200)).toBe(true);
    expect(statuses[60]).toBe(429);
    const other = await app.inject({ url: "/health", remoteAddress: "10.2.0.2" });
    expect(other.statusCode).toBe(200);
  });
});

describe("guardrail", () => {
  it("only /health and the per-user routes set their own limit, and none switches it off", () => {
    const own = routes
      .filter((r) => r.method !== "HEAD" && r.config?.rateLimit !== undefined && r.url !== TYPING)
      .map((r) => r.url);
    expect(own.sort()).toEqual([
      "/health",
      "/v1/documents/upload-url",
      "/v1/me/password",
      "/v1/patients/find-duplicates",
      "/v1/patients/search",
    ]);
    expect(routes.some((r) => r.config?.rateLimit === false)).toBe(false);
  });
});
