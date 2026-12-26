import { MeResponse, Problem, type Role, sortRoles } from "@oneswasth/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type App, buildApp } from "../../src/app";
import { loadApiEnv } from "../../src/config/env";
import { closeDb, initDb } from "../../src/db/client";
import { createAuthClient } from "../../src/lib/supabase-auth";
import { createPlatform } from "../../src/modules/platform";
import { anyRole } from "../../src/plugins/auth";
import { URLS } from "./env";
import { gotrue } from "./helpers/gotrue";
import { rawSeed } from "./helpers/raw-seed";

const seed = rawSeed();
const authAdmin = createAuthClient({ url: URLS.supabaseUrl, secretKey: URLS.secretKey }).admin;
const userAuth = createAuthClient({ url: URLS.supabaseUrl, publishableKey: URLS.publishableKey });
const platform = createPlatform({ auth: authAdmin, requestId: "cli-account-test" });
const authIds: string[] = [];
const run = Math.floor(Math.random() * 1e6).toString(36);
let n = 0;
let app: App;

const env = () =>
  loadApiEnv({
    APP_ENV: "local",
    LOG_LEVEL: "silent",
    DATABASE_URL_API: URLS.api,
    SUPABASE_URL: URLS.supabaseUrl,
    SUPABASE_PUBLISHABLE_KEY: URLS.publishableKey,
    SUPABASE_STORAGE_PASSWORD: URLS.storagePassword,
  });

async function makeApp(overrides: Parameters<typeof buildApp>[1] = {}) {
  const a = await buildApp(env(), overrides);
  a.get("/v1/_t/normal", { config: { access: anyRole } }, async (req) => ({ ok: req.ctx.userId }));
  await a.ready();
  return a;
}

beforeAll(async () => {
  initDb(URLS.api, { max: 5 });
  app = await makeApp();
});
afterAll(async () => {
  await app.close();
  await closeDb();
  await seed.cleanup();
  await Promise.all(authIds.map((id) => authAdmin.deleteUser(id).catch(() => undefined)));
});

async function clinic(sub: "active" | "inactive" = "active") {
  const code = `a${run}-${++n}`;
  const { id } = await platform.createClinic({ code, name: `Clinic ${code}` });
  seed.track("clinic", id);
  if (sub === "active") {
    await platform.setSubscription({ clinicCode: code, status: "active", force: true });
  }
  return { code, id };
}
/** With `password` the user is ready to use; without it they must change a temp password. */
async function person(clinicCode: string, roles: Role[], password?: string, email?: string) {
  const mobile = seed.nextMobile();
  const r = await platform.createUser({
    clinicCode,
    fullName: "Asha Verma",
    mobile,
    roles,
    ...(password && { initialPassword: password }),
    ...(email && { email }),
  });
  authIds.push(r.userId);
  seed.track("user", r.userId);
  const pw = password ?? r.tempPassword;
  return { id: r.userId, mobile, password: pw, token: await gotrue.signIn(mobile, pw) };
}
const req = (
  method: "GET" | "PATCH" | "POST",
  url: string,
  token: string,
  payload?: unknown,
  a = app,
) =>
  a.inject({
    method,
    url,
    headers: { authorization: `Bearer ${token}` },
    ...(payload ? { payload: payload as object } : {}),
  });
const code = (res: { json(): unknown }) => Problem.parse(res.json()).code;
const dbUser = async (id: string) =>
  (await seed.admin`select * from app.users where id = ${id}`)[0];
const audits = (clinicId: string, action: string) =>
  seed.admin`select * from app.audit_events where clinic_id = ${clinicId} and action = ${action} order by at`;

describe("GET /v1/me", () => {
  it.each<[string, Role[]]>([
    ["receptionist", ["receptionist"]],
    ["doctor", ["doctor"]],
    ["owner", ["owner"]],
    ["owner+doctor", ["owner", "doctor"]],
  ])("returns the documented shape for a %s", async (_, roles) => {
    const c = await clinic();
    const u = await person(
      c.code,
      roles,
      "Known1234pw",
      roles.includes("owner") ? "owner@clinic.in" : undefined,
    );
    const res = await req("GET", "/v1/me", u.token);
    expect(res.statusCode).toBe(200);
    const me = MeResponse.parse(res.json());
    expect(me.roles).toEqual(sortRoles(roles));
    expect(me).toMatchObject({
      user: {
        id: u.id,
        fullName: "Asha Verma",
        mobileE164: u.mobile,
        preferredLanguage: "en",
        mustChangePassword: false,
      },
      clinic: { id: c.id, code: c.code, timezone: "Asia/Kolkata", access: "active" },
    });
    expect(me.user.email).toBe(roles.includes("owner") ? "owner@clinic.in" : undefined);
  });

  it("works while the password must be changed", async () => {
    const c = await clinic();
    const u = await person(c.code, ["doctor"]);
    const res = await req("GET", "/v1/me", u.token);
    expect(res.statusCode).toBe(200);
    expect(res.json().user.mustChangePassword).toBe(true);
  });

  it("works for an inactive and a suspended clinic, reporting the state", async () => {
    const c = await clinic("inactive");
    const u = await person(c.code, ["receptionist"], "Known1234pw");
    expect((await req("GET", "/v1/me", u.token)).json().clinic.access).toBe("inactive");
    await platform.setSubscription({ clinicCode: c.code, status: "active", force: true });
    await platform.suspend({ clinicCode: c.code, reason: "test" });
    const res = await req("GET", "/v1/me", u.token);
    expect([res.statusCode, res.json().clinic.access]).toEqual([200, "suspended"]);
    expect(JSON.stringify(res.json())).not.toMatch(/test/); // the suspension reason is not exposed
  });

  it("needs a token", async () => {
    expect((await app.inject("/v1/me")).statusCode).toBe(401);
  });
});

describe("PATCH /v1/me", () => {
  it("persists the language, audits before/after, and returns the updated profile", async () => {
    const c = await clinic();
    const u = await person(c.code, ["doctor"], "Known1234pw");
    const res = await req("PATCH", "/v1/me", u.token, { preferredLanguage: "hi" });
    expect(res.statusCode).toBe(200);
    expect(MeResponse.parse(res.json()).user.preferredLanguage).toBe("hi");
    expect((await dbUser(u.id))?.preferred_language).toBe("hi");
    expect((await req("GET", "/v1/me", u.token)).json().user.preferredLanguage).toBe("hi");
    const [ev] = await audits(c.id, "user.updated");
    expect(ev).toMatchObject({
      actor_kind: "user",
      actor_user_id: u.id,
      actor_roles: ["doctor"],
      entity_id: u.id,
      before: { preferredLanguage: "en" },
      after: { preferredLanguage: "hi" },
    });
    expect(ev?.request_id).toBeTruthy();
  });

  it("edits own name and email; the audit row names the fields but never holds the values", async () => {
    const c = await clinic();
    const u = await person(c.code, ["receptionist"], "Known1234pw");
    const res = await req("PATCH", "/v1/me", u.token, {
      fullName: "  Meera   Rao ",
      email: " meera@example.com ",
    });
    expect(res.statusCode).toBe(200);
    expect(MeResponse.parse(res.json()).user).toMatchObject({
      fullName: "Meera Rao",
      email: "meera@example.com",
    });
    expect(await dbUser(u.id)).toMatchObject({
      full_name: "Meera Rao",
      email: "meera@example.com",
    });
    // a later GET reads the stored values
    expect(MeResponse.parse((await req("GET", "/v1/me", u.token)).json()).user.fullName).toBe(
      "Meera Rao",
    );
    const [event] = await audits(c.id, "user.updated");
    expect(event?.after).toEqual({ changedFields: ["fullName", "email"] });
    expect(JSON.stringify(event)).not.toMatch(/Meera|meera@/);
  });

  it("language and name together: the language value is audited, the name only by field", async () => {
    const c = await clinic();
    const u = await person(c.code, ["doctor"], "Known1234pw");
    await req("PATCH", "/v1/me", u.token, { preferredLanguage: "hi", fullName: "Dr New" });
    const [event] = await audits(c.id, "user.updated");
    expect(event?.before).toEqual({ preferredLanguage: "en" });
    expect(event?.after).toEqual({ preferredLanguage: "hi", changedFields: ["fullName"] });
  });

  it("a user cannot change anyone else's name: only the caller's own row is touched", async () => {
    const c = await clinic();
    const a = await person(c.code, ["owner"], "Known1234pw");
    const b = await person(c.code, ["receptionist"], "Known1234pw");
    await req("PATCH", "/v1/me", a.token, { fullName: "Changed By A" });
    expect((await dbUser(b.id))?.full_name).toBe("Asha Verma");
  });

  it("an unchanged language writes no audit row", async () => {
    const c = await clinic();
    const u = await person(c.code, ["doctor"], "Known1234pw");
    expect((await req("PATCH", "/v1/me", u.token, { preferredLanguage: "en" })).statusCode).toBe(
      200,
    );
    expect(await audits(c.id, "user.updated")).toHaveLength(0);
  });

  it("rejects an empty body, a blank name and a bad email", async () => {
    const c = await clinic();
    const u = await person(c.code, ["receptionist"], "Known1234pw");
    for (const payload of [
      { fullName: "   " },
      { email: "not-an-email" },
      { mobileE164: "+919000000001" },
    ]) {
      expect(code(await req("PATCH", "/v1/me", u.token, payload))).toBe("validation_failed");
    }
    expect((await dbUser(u.id))?.full_name).toBe("Asha Verma");
  });

  it("rejects an unsupported language and unknown fields, and nothing reaches the DB", async () => {
    const c = await clinic();
    const u = await person(c.code, ["doctor"], "Known1234pw");
    const other = await clinic();
    for (const payload of [
      { preferredLanguage: "fr" },
      { preferredLanguage: "hi", clinicId: other.id },
      { preferredLanguage: "hi", mustChangePassword: true },
      { preferredLanguage: "hi", status: "deactivated" },
      {},
    ]) {
      const res = await req("PATCH", "/v1/me", u.token, payload);
      expect([res.statusCode, code(res)]).toEqual([400, "validation_failed"]);
    }
    expect(await dbUser(u.id)).toMatchObject({
      preferred_language: "en",
      status: "active",
      must_change_password: false,
    });
  });

  it("saves the language, but not name or email, while the password must change or the clinic is closed", async () => {
    const cases = [
      { state: "active", password: undefined, refused: "password_change_required" },
      { state: "inactive", password: "Known1234pw", refused: "clinic_inactive" },
      { state: "suspended", password: "Known1234pw", refused: "clinic_inactive" },
    ] as const;
    for (const { state, password, refused } of cases) {
      const c = await clinic(state === "suspended" ? "active" : state);
      const u = await person(c.code, ["doctor"], password);
      if (state === "suspended") {
        await platform.suspend({ clinicCode: c.code, reason: "test" });
      }
      const res = await req("PATCH", "/v1/me", u.token, { preferredLanguage: "hi" });
      expect(res.statusCode).toBe(200);
      for (const payload of [{ fullName: "New Name" }, { email: "new@example.com" }]) {
        const blocked = await req("PATCH", "/v1/me", u.token, {
          preferredLanguage: "en",
          ...payload,
        });
        expect(code(blocked)).toBe(refused);
      }
      expect(await dbUser(u.id)).toMatchObject({
        preferred_language: "hi",
        full_name: "Asha Verma",
      });
    }
  });
});

describe("POST /v1/me/password", () => {
  const change = (token: string, currentPassword: string, newPassword: string, a = app) =>
    req("POST", "/v1/me/password", token, { currentPassword, newPassword }, a);

  it("success: clears the flag, audits it, switches the password and revokes the other sessions", async () => {
    const c = await clinic();
    const u = await person(c.code, ["receptionist"]); // temp password, must change
    const other = await userAuth.passwordGrant(
      `${u.mobile.slice(1)}@users.oneswasth.internal`,
      u.password,
    ); // a second session
    expect(code(await req("GET", "/v1/_t/normal", u.token))).toBe("password_change_required");

    const res = await change(u.token, u.password, "Fresh5678xyz");
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe("");

    expect((await dbUser(u.id))?.must_change_password).toBe(false);
    const [ev] = await audits(c.id, "user.password_changed");
    expect(ev).toMatchObject({
      actor_kind: "user",
      actor_user_id: u.id,
      entity_id: u.id,
      before: { mustChangePassword: true },
      after: { mustChangePassword: false },
    });
    expect(JSON.stringify(ev)).not.toMatch(/Fresh5678xyz|Temp/);

    await expect(gotrue.signIn(u.mobile, u.password)).rejects.toThrow(/invalid_credentials/); // old password dead
    expect(await gotrue.signIn(u.mobile, "Fresh5678xyz")).toBeTruthy();
    const refresh = (t: string) =>
      fetch(`${URLS.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: { "content-type": "application/json", apikey: URLS.publishableKey },
        body: JSON.stringify({ refresh_token: t }),
      });
    expect((await refresh(other.refreshToken)).status).toBe(400); // the earlier session is gone
    // ...and the same token now passes the normal pipeline: the flag is cleared
    expect((await req("GET", "/v1/_t/normal", u.token)).statusCode).toBe(200);
    expect((await req("GET", "/v1/me", u.token)).json().user.mustChangePassword).toBe(false);
  });

  it("revokes access tokens issued before the change; the caller's refreshed token works", async () => {
    const c = await clinic();
    const u = await person(c.code, ["doctor"], "Known1234pw");
    const email = `${u.mobile.slice(1)}@users.oneswasth.internal`;
    const caller = await userAuth.passwordGrant(email, "Known1234pw");
    const other = await userAuth.passwordGrant(email, "Known1234pw");
    expect((await req("GET", "/v1/me", other.accessToken)).statusCode).toBe(200);
    expect((await dbUser(u.id))?.tokens_valid_after).toBeNull();
    await new Promise((r) => setTimeout(r, 6_000)); // past the 5 s clock-skew leeway

    expect((await change(caller.accessToken, "Known1234pw", "Fresh5678xyz")).statusCode).toBe(204);
    expect((await dbUser(u.id))?.tokens_valid_after).toBeInstanceOf(Date);

    // the other session's access token is dead at once, not after its 1 h expiry
    const refused = await req("GET", "/v1/me", other.accessToken);
    expect([refused.statusCode, code(refused)]).toEqual([401, "unauthorized"]);
    // so is the caller's own old one: the SPA swaps it for a fresh one right after the change
    expect((await req("GET", "/v1/me", caller.accessToken)).statusCode).toBe(401);
    const res = await fetch(`${URLS.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: URLS.publishableKey },
      body: JSON.stringify({ refresh_token: caller.refreshToken }),
    });
    expect(res.status).toBe(200); // the caller's refresh token survives "sign out others"
    const refreshed = ((await res.json()) as { access_token: string }).access_token;
    expect((await req("GET", "/v1/me", refreshed)).statusCode).toBe(200);
    // a token minted after the change works as well
    expect(
      (await req("GET", "/v1/me", await gotrue.signIn(u.mobile, "Fresh5678xyz"))).statusCode,
    ).toBe(200);
  });

  it("works for a user who is not forced to change (profile mode)", async () => {
    const c = await clinic();
    const u = await person(c.code, ["doctor"], "Known1234pw");
    expect((await change(u.token, "Known1234pw", "Other5678xyz")).statusCode).toBe(204);
    expect(await gotrue.signIn(u.mobile, "Other5678xyz")).toBeTruthy();
  });

  it("works while the clinic is inactive (own-account route)", async () => {
    const c = await clinic("inactive");
    const u = await person(c.code, ["doctor"]);
    expect((await change(u.token, u.password, "Fresh5678xyz")).statusCode).toBe(204);
  });

  it("a wrong current password is 400 current_password_incorrect and changes nothing", async () => {
    const c = await clinic();
    const u = await person(c.code, ["doctor"]);
    const res = await change(u.token, "Wrong1234xyz", "Fresh5678xyz");
    expect([res.statusCode, code(res)]).toEqual([400, "current_password_incorrect"]);
    expect((await dbUser(u.id))?.must_change_password).toBe(true);
    expect(await audits(c.id, "user.password_changed")).toHaveLength(0);
    expect(await gotrue.signIn(u.mobile, u.password)).toBeTruthy();
  });

  it("a weak or unchanged new password fails validation before GoTrue is called", async () => {
    const c = await clinic();
    const u = await person(c.code, ["doctor"], "Known1234pw");
    for (const newPassword of ["short1", "onlylettersnodigits", "12345678901", "Known1234pw"]) {
      const res = await change(u.token, "Known1234pw", newPassword);
      expect([res.statusCode, code(res)]).toEqual([400, "validation_failed"]);
    }
    expect(await gotrue.signIn(u.mobile, "Known1234pw")).toBeTruthy();
  });

  it("an unknown body field is rejected and never reaches the DB", async () => {
    const c = await clinic();
    const u = await person(c.code, ["doctor"]);
    const res = await req("POST", "/v1/me/password", u.token, {
      currentPassword: "Wrong1234xyz",
      newPassword: "Fresh5678xyz",
      mustChangePassword: false,
      clinicId: c.id,
    });
    expect([res.statusCode, code(res)]).toEqual([400, "validation_failed"]);
    expect((await dbUser(u.id))?.must_change_password).toBe(true);
  });

  it("the 6th attempt within a minute is 429 rate_limited; another user is unaffected", async () => {
    const c = await clinic();
    const u = await person(c.code, ["doctor"], "Known1234pw");
    const v = await person(c.code, ["owner"], "Known1234pw");
    for (let i = 1; i <= 5; i++) {
      const res = await change(u.token, "Wrong1234xyz", "Fresh5678xyz");
      expect([i, res.statusCode]).toEqual([i, 400]);
    }
    const limited = await change(u.token, "Known1234pw", "Fresh5678xyz"); // even the right password
    expect([limited.statusCode, code(limited)]).toEqual([429, "rate_limited"]);
    expect((await dbUser(u.id))?.preferred_language).toBe("en");
    expect(await gotrue.signIn(u.mobile, "Known1234pw")).toBeTruthy(); // not changed
    const other = await change(v.token, "Wrong1234xyz", "Fresh5678xyz");
    expect(other.statusCode).toBe(400); // v has their own counter
  });

  it("invalid bodies do not use up the attempts", async () => {
    const c = await clinic();
    const u = await person(c.code, ["doctor"], "Known1234pw");
    for (let i = 0; i < 8; i++) {
      expect((await change(u.token, "Known1234pw", "weak")).statusCode).toBe(400);
    }
    expect((await change(u.token, "Known1234pw", "Fresh5678xyz")).statusCode).toBe(204);
  });

  it("a deactivated user, an unauthenticated caller and a bad token cannot reach it", async () => {
    const c = await clinic();
    const u = await person(c.code, ["doctor"]);
    await platform.deactivateUser({ mobile: u.mobile });
    expect(code(await change(u.token, u.password, "Fresh5678xyz"))).toBe("account_deactivated");
    expect(
      (await app.inject({ method: "POST", url: "/v1/me/password", payload: {} })).statusCode,
    ).toBe(401);
  });

  it("fails closed when the other sessions cannot be revoked; the new password then works as the current one", async () => {
    const c = await clinic();
    const u = await person(c.code, ["doctor"]);
    const flaky = await makeApp({
      authClient: {
        ...userAuth,
        logout: async (t, scope) => {
          if (scope === "others") {
            throw new Error("gotrue hiccup");
          }
          return userAuth.logout(t, scope);
        },
      },
    });
    try {
      const res = await change(u.token, u.password, "Fresh5678xyz", flaky);
      expect(res.statusCode).toBe(500);
      expect(code(res)).toBe("internal_error");
      expect(res.body).not.toContain("hiccup");
    } finally {
      await flaky.close();
      initDb(URLS.api, { max: 5 }); // closing an app closes the process-wide DB pool; reopen it
    }
    // the password did change in GoTrue, but the flag was not cleared and nothing was audited
    expect((await dbUser(u.id))?.must_change_password).toBe(true);
    expect(await audits(c.id, "user.password_changed")).toHaveLength(0);
    const token = await gotrue.signIn(u.mobile, "Fresh5678xyz");
    // the user is asked again and can simply enter the password they just chose
    expect((await change(token, "Fresh5678xyz", "Final5678xyz")).statusCode).toBe(204);
    expect((await dbUser(u.id))?.must_change_password).toBe(false);
  });
});
