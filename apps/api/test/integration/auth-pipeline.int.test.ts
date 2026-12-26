import { newId, Problem, type Role } from "@oneswasth/shared";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type App, buildApp } from "../../src/app";
import { loadApiEnv } from "../../src/config/env";
import { anyRole, publicAccess, requireRole, setupAccess } from "../../src/plugins/auth";
import { URLS } from "./env";
import { gotrue } from "./helpers/gotrue";
import { rawSeed } from "./helpers/raw-seed";

const seed = rawSeed();
const authIds: string[] = [];
let app: App;

beforeAll(async () => {
  app = await buildApp(
    loadApiEnv({
      APP_ENV: "local",
      LOG_LEVEL: "silent",
      DATABASE_URL_API: URLS.api,
      SUPABASE_URL: URLS.supabaseUrl,
      SUPABASE_PUBLISHABLE_KEY: URLS.publishableKey,
      SUPABASE_STORAGE_PASSWORD: URLS.storagePassword,
    }),
  );
  // Test-only routes: registered on this instance only, never in the shipped app.
  const echo = async (req: {
    ctx: { clinicId: string; roles: readonly Role[] };
    auth: { clinic: { access: string } };
  }) => ({
    clinicId: req.ctx.clinicId,
    roles: req.ctx.roles,
    access: req.auth.clinic.access,
  });
  app.get("/v1/_t/public", { config: { access: publicAccess } }, async () => ({ ok: true }));
  app.get("/v1/_t/any", { config: { access: anyRole } }, echo);
  app.get("/v1/_t/owner", { config: { access: requireRole("owner") } }, echo);
  app.get("/v1/_t/doctor", { config: { access: requireRole("doctor") } }, echo);
  app.get(
    "/v1/_t/setup",
    { config: { access: setupAccess("owner", "receptionist", "doctor") } },
    echo,
  );
  app.get("/v1/_t/setup-owner", { config: { access: setupAccess("owner") } }, echo);
  app.get(
    "/v1/_t/me",
    {
      config: {
        access: { roles: "any", allowPasswordChangeRequired: true, allowInactiveClinic: true },
      },
    },
    echo,
  );
  await app.ready();
});

afterAll(async () => {
  await app.close();
  await seed.cleanup();
  await Promise.all(authIds.map((id) => gotrue.deleteUser(id)));
});

/** A real GoTrue user, an app user with the given memberships, and a signed-in token. */
async function person(o: {
  clinic: string;
  roles?: Role[];
  status?: "active" | "deactivated";
  mustChange?: boolean;
}) {
  const mobile = seed.nextMobile();
  const id = await gotrue.createUser(mobile);
  authIds.push(id);
  await seed.user({
    id,
    mobile,
    ...(o.status && { status: o.status }),
    mustChange: o.mustChange ?? false,
  });
  for (const role of o.roles ?? ["receptionist"]) {
    await seed.member(o.clinic, id, role, o.status === "deactivated" ? "deactivated" : "active");
  }
  return { id, token: await gotrue.signIn(mobile) };
}

const get = (url: string, token?: string) =>
  app.inject({ url, headers: token ? { authorization: `Bearer ${token}` } : {} });
const code = (res: { json(): unknown }) => Problem.parse(res.json()).code;
const setClinic = (id: string, sub: "active" | "inactive", suspended = false) =>
  seed.admin`update app.clinics set subscription_status = ${sub},
    suspended_at = ${suspended ? new Date() : null}, suspension_reason = ${suspended ? "test" : null}
    where id = ${id}`;

describe("1. authenticate", () => {
  it("public routes need no token", async () => {
    expect((await get("/v1/_t/public")).statusCode).toBe(200);
  });
  it.each([
    ["no token", undefined],
    ["a garbage token", "garbage"],
    ["the publishable key (not a user token)", URLS.publishableKey],
  ])("%s -> 401 unauthorized", async (_, token) => {
    const res = await get("/v1/_t/any", token);
    expect(res.statusCode).toBe(401);
    expect(code(res)).toBe("unauthorized");
  });
  it("a well-formed token signed by another key -> 401", async () => {
    const { privateKey, publicKey } = await generateKeyPair("ES256");
    await exportJWK(publicKey); // not published anywhere: the verifier cannot know it
    const forged = await new SignJWT({})
      .setProtectedHeader({ alg: "ES256", kid: "forged" })
      .setIssuer(`${URLS.supabaseUrl}/auth/v1`)
      .setAudience("authenticated")
      .setSubject(newId())
      .setExpirationTime("1h")
      .sign(privateKey);
    expect((await get("/v1/_t/any", forged)).statusCode).toBe(401);
  });
  it("a valid token for a GoTrue user with no app user -> 403 forbidden", async () => {
    const mobile = seed.nextMobile();
    authIds.push(await gotrue.createUser(mobile));
    const res = await get("/v1/_t/any", await gotrue.signIn(mobile));
    expect([res.statusCode, code(res)]).toEqual([403, "forbidden"]);
  });
});

describe("2-5. a normal user", () => {
  it("gets context from the membership; owner+doctor passes owner and doctor routes", async () => {
    const clinic = await seed.clinic({ subscription: "active" });
    const u = await person({ clinic, roles: ["owner", "doctor"] });
    const res = await get("/v1/_t/any?clinicId=other", u.token);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ clinicId: clinic, access: "active" });
    expect([...res.json().roles].sort()).toEqual(["doctor", "owner"]);
    expect((await get("/v1/_t/owner", u.token)).statusCode).toBe(200);
    expect((await get("/v1/_t/doctor", u.token)).statusCode).toBe(200);
  });
  it("a receptionist gets 403 forbidden on owner and doctor routes", async () => {
    const clinic = await seed.clinic({ subscription: "active" });
    const u = await person({ clinic });
    expect(code(await get("/v1/_t/owner", u.token))).toBe("forbidden");
    expect(code(await get("/v1/_t/doctor", u.token))).toBe("forbidden");
  });
});

describe("2. deactivation is enforced on every request", () => {
  it("a user deactivated in the DB only is blocked although the JWT is still valid", async () => {
    const clinic = await seed.clinic({ subscription: "active" });
    const u = await person({ clinic });
    expect((await get("/v1/_t/any", u.token)).statusCode).toBe(200);

    await seed.admin`update app.users set status = 'deactivated', deactivated_at = now() where id = ${u.id}`;
    const res = await get("/v1/_t/any", u.token); // same token, nothing else changed
    expect([res.statusCode, code(res)]).toEqual([403, "account_deactivated"]);

    await seed.admin`update app.users set status = 'active', deactivated_at = null where id = ${u.id}`;
    expect((await get("/v1/_t/any", u.token)).statusCode).toBe(200);
  });
  it("deactivated memberships alone (user still active) -> 403 forbidden", async () => {
    const clinic = await seed.clinic({ subscription: "active" });
    const u = await person({ clinic });
    await seed.admin`update app.clinic_memberships set status = 'deactivated' where user_id = ${u.id}`;
    expect(code(await get("/v1/_t/any", u.token))).toBe("forbidden");
  });
});

describe("2. must change password", () => {
  it("blocks normal routes, allows the own-account route", async () => {
    const clinic = await seed.clinic({ subscription: "active" });
    const u = await person({ clinic, mustChange: true });
    const res = await get("/v1/_t/any", u.token);
    expect([res.statusCode, code(res)]).toEqual([403, "password_change_required"]);
    expect((await get("/v1/_t/me", u.token)).statusCode).toBe(200);
  });
});

describe("3. inactive and suspended clinics", () => {
  it("block normal routes; own-account routes report the state; reinstating restores access", async () => {
    const clinic = await seed.clinic({ subscription: "inactive" });
    const u = await person({ clinic });

    let res = await get("/v1/_t/any", u.token);
    expect([res.statusCode, code(res)]).toEqual([403, "clinic_inactive"]);
    expect((await get("/v1/_t/me", u.token)).json()).toMatchObject({
      clinicId: clinic,
      access: "inactive",
    });

    await setClinic(clinic, "active");
    expect((await get("/v1/_t/any", u.token)).statusCode).toBe(200); // next request, same token

    await setClinic(clinic, "active", true);
    res = await get("/v1/_t/any", u.token);
    expect([res.statusCode, code(res)]).toEqual([403, "clinic_inactive"]);
    expect((await get("/v1/_t/me", u.token)).json()).toMatchObject({ access: "suspended" });

    await setClinic(clinic, "active");
    expect((await get("/v1/_t/any", u.token)).statusCode).toBe(200);
  });
});

describe("3. setup access while the clinic is inactive", () => {
  const blocked = async (url: string, token: string) => {
    const res = await get(url, token);
    return [res.statusCode, code(res)];
  };

  it("lets the owner (also owner + doctor) in, and keeps every other role out", async () => {
    const clinic = await seed.clinic({ subscription: "inactive" });
    const owner = await person({ clinic, roles: ["owner"] });
    const ownerDoctor = await person({ clinic, roles: ["owner", "doctor"] });
    const doctor = await person({ clinic, roles: ["doctor"] });
    const receptionist = await person({ clinic, roles: ["receptionist"] });

    for (const u of [owner, ownerDoctor]) {
      const res = await get("/v1/_t/setup", u.token);
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ clinicId: clinic, access: "inactive" });
    }
    for (const u of [doctor, receptionist]) {
      expect(await blocked("/v1/_t/setup", u.token)).toEqual([403, "clinic_inactive"]);
    }
  });

  it("still applies the route's own roles after the inactive check", async () => {
    const clinic = await seed.clinic({ subscription: "inactive" });
    const ownerDoctor = await person({ clinic, roles: ["owner", "doctor"] });
    // setupAccess("doctor") would admit a doctor role, but only the owner passes the inactive gate.
    const doctorOnly = await person({ clinic, roles: ["doctor"] });
    expect((await get("/v1/_t/setup-owner", ownerDoctor.token)).statusCode).toBe(200);
    expect(await blocked("/v1/_t/setup-owner", doctorOnly.token)).toEqual([403, "clinic_inactive"]);
  });

  it("never admits anyone to a suspended clinic, and a normal route stays blocked for the owner", async () => {
    const clinic = await seed.clinic({ subscription: "inactive" });
    const owner = await person({ clinic, roles: ["owner"] });
    expect(await blocked("/v1/_t/any", owner.token)).toEqual([403, "clinic_inactive"]);

    await setClinic(clinic, "inactive", true);
    expect(await blocked("/v1/_t/setup", owner.token)).toEqual([403, "clinic_inactive"]);

    await setClinic(clinic, "active", true);
    expect(await blocked("/v1/_t/setup", owner.token)).toEqual([403, "clinic_inactive"]);

    await setClinic(clinic, "active");
    expect((await get("/v1/_t/setup", owner.token)).statusCode).toBe(200);
  });

  it("an active clinic needs no special case: roles decide", async () => {
    const clinic = await seed.clinic({ subscription: "active" });
    const receptionist = await person({ clinic, roles: ["receptionist"] });
    expect((await get("/v1/_t/setup", receptionist.token)).statusCode).toBe(200);
    expect(code(await get("/v1/_t/setup-owner", receptionist.token))).toBe("forbidden");
  });
});

describe("ordering", () => {
  it("a deactivated user in an inactive clinic gets account_deactivated", async () => {
    const clinic = await seed.clinic({ subscription: "inactive" });
    const u = await person({ clinic, status: "deactivated", mustChange: true });
    expect(code(await get("/v1/_t/any", u.token))).toBe("account_deactivated");
  });
  it("a must-change user in an inactive clinic gets password_change_required on a normal route", async () => {
    const clinic = await seed.clinic({ subscription: "inactive" });
    const u = await person({ clinic, mustChange: true });
    expect(code(await get("/v1/_t/any", u.token))).toBe("password_change_required");
  });
  it("the clinic gate wins over the role check", async () => {
    const clinic = await seed.clinic({ subscription: "inactive" });
    const u = await person({ clinic });
    expect(code(await get("/v1/_t/owner", u.token))).toBe("clinic_inactive");
  });
});

describe("tenant isolation of the context", () => {
  it("two users in different clinics each get only their own clinic", async () => {
    const a = await seed.clinic({ subscription: "active" });
    const b = await seed.clinic({ subscription: "active" });
    const ua = await person({ clinic: a });
    const ub = await person({ clinic: b, roles: ["doctor"] });
    expect((await get("/v1/_t/any", ua.token)).json().clinicId).toBe(a);
    expect((await get(`/v1/_t/any?clinic_id=${a}`, ub.token)).json()).toMatchObject({
      clinicId: b,
      roles: ["doctor"],
    });
  });
});
