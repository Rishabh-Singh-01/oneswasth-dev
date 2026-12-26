import { newId, Problem, type Role } from "@oneswasth/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type App, buildApp } from "../../src/app";
import { loadApiEnv } from "../../src/config/env";
import type { AuthContext } from "../../src/db/auth-context";
import { InvalidTokenError, VerifierUnavailableError } from "../../src/lib/jwt";
import {
  anyRole,
  publicAccess,
  type RouteAccess,
  requireRole,
  setupAccess,
} from "../../src/plugins/auth";

const USER = newId();
const CLINIC = newId();

type Opts = {
  status?: "active" | "deactivated";
  mustChange?: boolean;
  clinic?: "active" | "inactive" | "suspended" | "none";
  roles?: Role[];
  unknownUser?: boolean;
  tokensValidAfter?: Date | null;
};
const authFor = (o: Opts): AuthContext | null => {
  if (o.unknownUser) {
    return null;
  }
  const c = o.clinic ?? "active";
  return {
    user: {
      id: USER,
      fullName: "T",
      mobileE164: "+919876543210",
      email: null,
      status: o.status ?? "active",
      mustChangePassword: o.mustChange ?? false,
      preferredLanguage: "en",
      tokensValidAfter: o.tokensValidAfter ?? null,
    },
    clinic:
      c === "none"
        ? null
        : {
            id: CLINIC,
            code: "t",
            name: "T",
            timezone: "Asia/Kolkata",
            subscriptionStatus: c === "inactive" ? "inactive" : "active",
            suspendedAt: c === "suspended" ? new Date() : null,
          },
    roles: o.roles ?? ["receptionist"],
  };
};

let current: Opts = {};
/** The `iat` the verifier reports for the "good" token, in seconds. */
let issuedAt = Math.floor(Date.now() / 1000);
const loadAuth = vi.fn(async () => authFor(current));
const verify = vi.fn(async (t: string) => {
  if (t === "outage") {
    throw new VerifierUnavailableError(new Error("jwks down"));
  }
  if (t !== "good") {
    throw new InvalidTokenError("bad token");
  }
  return { userId: USER, issuedAt };
});

const routes: Record<string, RouteAccess> = {
  "/v1/_t/public": publicAccess,
  "/v1/_t/any": anyRole,
  "/v1/_t/owner": requireRole("owner"),
  "/v1/_t/doctor": requireRole("doctor"),
  "/v1/_t/own-account": {
    roles: "any",
    allowPasswordChangeRequired: true,
    allowInactiveClinic: true,
  },
  "/v1/_t/setup": setupAccess("owner", "receptionist", "doctor"),
  "/v1/_t/setup-owner": setupAccess("owner"),
  "/v1/_t/setup-doctor": setupAccess("doctor"),
  "/v1/_t/pw-only": { roles: "any", allowPasswordChangeRequired: true },
};

const build = async (extra?: (app: App) => void) => {
  const app = await buildApp(
    loadApiEnv({
      APP_ENV: "local",
      LOG_LEVEL: "silent",
      DATABASE_URL_API: "postgres://x:x@127.0.0.1:1/x",
      SUPABASE_URL: "http://127.0.0.1:1",
      SUPABASE_PUBLISHABLE_KEY: "k",
      SUPABASE_STORAGE_PASSWORD: "unit-test-password",
    }),
    { verifier: { verify }, loadAuth },
  );
  for (const [url, access] of Object.entries(routes)) {
    app.get(url, { config: { access } }, async (req) =>
      "ctx" in req && req.ctx
        ? {
            clinicId: req.ctx.clinicId,
            roles: req.ctx.roles,
            access: req.auth.clinic.access,
            actor: req.ctx.actorKind,
          }
        : { anonymous: true },
    );
  }
  extra?.(app);
  await app.ready();
  return app;
};

let app: App;
beforeEach(async () => {
  current = {};
  issuedAt = Math.floor(Date.now() / 1000);
  loadAuth.mockClear();
  verify.mockClear();
  app = await build();
});
afterEach(() => app.close());

const get = (url: string, token: string | null = "good", headers: Record<string, string> = {}) =>
  app.inject({
    url,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
  });
const code = (res: { json(): unknown }) => Problem.parse(res.json()).code;

describe("route access guard", () => {
  it("boot fails when a /v1 route declares no access", async () => {
    await expect(build((a) => a.get("/v1/_t/forgot", async () => ({ ok: true })))).rejects.toThrow(
      /Route GET \/v1\/_t\/forgot has no access config/,
    );
  });
  it("routes outside /v1 need no declaration", async () => {
    const a = await build((x) => x.get("/_t/outside", async () => ({ ok: true })));
    expect((await a.inject("/_t/outside")).statusCode).toBe(200);
    await a.close();
  });
  it("the shipped routes all declare access (the app builds)", async () => {
    expect((await get("/health", null)).statusCode).not.toBe(401);
  });
});

describe("pipeline", () => {
  it("public routes skip the pipeline entirely", async () => {
    const res = await get("/v1/_t/public", null);
    expect(res.statusCode).toBe(200);
    expect(verify).not.toHaveBeenCalled();
    expect(loadAuth).not.toHaveBeenCalled();
  });

  it.each([
    ["no header", null],
    ["a bad token", "bad"],
  ])("1. authenticate: %s -> 401 and nothing else runs", async (_, token) => {
    const res = await get("/v1/_t/any", token);
    expect(res.statusCode).toBe(401);
    expect(code(res)).toBe("unauthorized");
    expect(loadAuth).not.toHaveBeenCalled();
  });
  it("1. authenticate: a verifier outage -> 503 service_unavailable, not 401", async () => {
    const res = await get("/v1/_t/any", "outage");
    expect([res.statusCode, code(res)]).toEqual([503, "service_unavailable"]);
    expect(loadAuth).not.toHaveBeenCalled();
  });
  it("1. authenticate: a non-Bearer scheme -> 401", async () => {
    const res = await app.inject({ url: "/v1/_t/any", headers: { authorization: "Basic good" } });
    expect(res.statusCode).toBe(401);
  });

  describe("1b. token revocation (tokens_valid_after)", () => {
    const changedAt = new Date("2026-12-20T10:00:00Z");
    const at = (offsetSeconds: number) => Math.floor(changedAt.getTime() / 1000) + offsetSeconds;

    it("refuses a token issued well before the change", async () => {
      current = { tokensValidAfter: changedAt };
      issuedAt = at(-60);
      const res = await get("/v1/_t/any");
      expect([res.statusCode, code(res)]).toEqual([401, "unauthorized"]);
    });
    it("accepts a token issued after the change", async () => {
      current = { tokensValidAfter: changedAt };
      issuedAt = at(+1);
      expect((await get("/v1/_t/any")).statusCode).toBe(200);
    });
    it("tolerates 5 s of clock skew, and no more", async () => {
      current = { tokensValidAfter: changedAt };
      issuedAt = at(-5);
      expect((await get("/v1/_t/any")).statusCode).toBe(200);
      issuedAt = at(-6);
      expect((await get("/v1/_t/any")).statusCode).toBe(401);
    });
    it("does nothing when the user never changed a password", async () => {
      current = { tokensValidAfter: null };
      issuedAt = 1;
      expect((await get("/v1/_t/any")).statusCode).toBe(200);
    });
    it("also applies to own-account routes", async () => {
      current = { tokensValidAfter: changedAt, mustChange: true };
      issuedAt = at(-60);
      expect((await get("/v1/_t/own-account")).statusCode).toBe(401);
    });
  });

  it("2. membership: no app user -> 403 forbidden", async () => {
    current = { unknownUser: true };
    const res = await get("/v1/_t/any");
    expect([res.statusCode, code(res)]).toEqual([403, "forbidden"]);
  });
  it("2. membership: no active membership -> 403 forbidden", async () => {
    current = { clinic: "none", roles: [] };
    expect(code(await get("/v1/_t/any"))).toBe("forbidden");
  });
  it("2. membership: deactivated -> 403 account_deactivated", async () => {
    current = { status: "deactivated", clinic: "none", roles: [] };
    const res = await get("/v1/_t/any");
    expect([res.statusCode, code(res)]).toEqual([403, "account_deactivated"]);
  });
  it("2. must-change-password blocks normal routes but not own-account routes", async () => {
    current = { mustChange: true };
    expect(code(await get("/v1/_t/any"))).toBe("password_change_required");
    expect((await get("/v1/_t/own-account")).statusCode).toBe(200);
  });

  it("3. inactive and suspended clinics block normal routes with clinic_inactive", async () => {
    for (const clinic of ["inactive", "suspended"] as const) {
      current = { clinic };
      const res = await get("/v1/_t/any");
      expect([res.statusCode, code(res)]).toEqual([403, "clinic_inactive"]);
    }
  });
  it("3. own-account routes still work and report the clinic's access state", async () => {
    current = { clinic: "inactive" };
    expect((await get("/v1/_t/own-account")).json()).toMatchObject({ access: "inactive" });
    current = { clinic: "suspended" };
    expect((await get("/v1/_t/own-account")).json()).toMatchObject({ access: "suspended" });
  });

  it("3. setup routes admit only the owner while the clinic is inactive", async () => {
    current = { clinic: "inactive", roles: ["owner"] };
    expect((await get("/v1/_t/setup")).statusCode).toBe(200);
    current = { clinic: "inactive", roles: ["owner", "doctor"] };
    expect((await get("/v1/_t/setup")).statusCode).toBe(200);
    for (const roles of [["receptionist"], ["doctor"]] as Role[][]) {
      current = { clinic: "inactive", roles };
      expect(code(await get("/v1/_t/setup"))).toBe("clinic_inactive");
    }
  });
  it("3. setup routes never admit anyone to a suspended clinic", async () => {
    current = { clinic: "suspended", roles: ["owner"] };
    expect(code(await get("/v1/_t/setup"))).toBe("clinic_inactive");
  });
  it("3. an inactive-clinic owner is still held to the route's roles", async () => {
    current = { clinic: "inactive", roles: ["owner"] };
    const res = await get("/v1/_t/setup-doctor"); // owner passes the inactive gate, not the role check
    expect([res.statusCode, code(res)]).toEqual([403, "forbidden"]);
  });
  it("3. non-setup routes do not open for the owner of an inactive clinic", async () => {
    current = { clinic: "inactive", roles: ["owner"] };
    expect(code(await get("/v1/_t/owner"))).toBe("clinic_inactive");
  });

  it("4. context: clinic and roles come from the membership, never the request", async () => {
    current = { roles: ["owner", "doctor"] };
    const res = await get("/v1/_t/any?clinicId=evil&clinic_id=evil", "good", {
      "x-clinic-id": newId(),
    });
    expect(res.json()).toEqual({
      clinicId: CLINIC,
      roles: ["owner", "doctor"],
      access: "active",
      actor: "user",
    });
  });

  it("5. role: any-of semantics, owner+doctor passes both", async () => {
    current = { roles: ["receptionist"] };
    expect(code(await get("/v1/_t/owner"))).toBe("forbidden");
    expect(code(await get("/v1/_t/doctor"))).toBe("forbidden");
    expect((await get("/v1/_t/any")).statusCode).toBe(200);
    current = { roles: ["owner", "doctor"] };
    expect((await get("/v1/_t/owner")).statusCode).toBe(200);
    expect((await get("/v1/_t/doctor")).statusCode).toBe(200);
  });
});

describe("step ordering", () => {
  it("deactivated beats must-change and inactive clinic", async () => {
    current = { status: "deactivated", mustChange: true, clinic: "inactive" };
    expect(code(await get("/v1/_t/any"))).toBe("account_deactivated");
  });
  it("must-change beats inactive clinic", async () => {
    current = { mustChange: true, clinic: "inactive" };
    expect(code(await get("/v1/_t/any"))).toBe("password_change_required");
  });
  it("a clinic gate still applies when only the password gate is lifted", async () => {
    current = { mustChange: true, clinic: "inactive" };
    expect(code(await get("/v1/_t/pw-only"))).toBe("clinic_inactive");
  });
  it("inactive clinic beats the role check", async () => {
    current = { clinic: "inactive", roles: ["receptionist"] };
    expect(code(await get("/v1/_t/owner"))).toBe("clinic_inactive");
  });
});
