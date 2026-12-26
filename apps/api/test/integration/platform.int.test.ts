import { loginEmailFor, type MobileE164, newId } from "@oneswasth/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type App, buildApp } from "../../src/app";
import { loadApiEnv } from "../../src/config/env";
import { closeDb, initDb } from "../../src/db/client";
import { createAuthClient } from "../../src/lib/supabase-auth";
import { type AdminAuth, createPlatform, PlatformError } from "../../src/modules/platform";
import { anyRole } from "../../src/plugins/auth";
import { URLS } from "./env";
import { gotrue } from "./helpers/gotrue";
import { rawSeed } from "./helpers/raw-seed";

const seed = rawSeed();
const authAdmin = createAuthClient({ url: URLS.supabaseUrl, secretKey: URLS.secretKey }).admin;
const REQUEST_ID = "cli-int-test";
const platform = createPlatform({ auth: authAdmin, requestId: REQUEST_ID });
const authIds: string[] = [];
let app: App;
let n = 0;
const run = Math.floor(Math.random() * 1e6).toString(36);

beforeAll(async () => {
  initDb(URLS.api, { max: 5 });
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
  app.get("/v1/_t/any", { config: { access: anyRole } }, async (req) => ({
    clinicId: req.ctx.clinicId,
  }));
  await app.ready();
});
afterAll(async () => {
  await app.close();
  await closeDb();
  await seed.cleanup();
  await Promise.all(authIds.map((id) => authAdmin.deleteUser(id).catch(() => undefined)));
});

/** A new clinic (and its id), tracked for cleanup. */
async function clinic(subscription: "active" | "inactive" = "active") {
  const code = `p${run}-${++n}`;
  const { id } = await platform.createClinic({ code, name: `Clinic ${code}` });
  seed.track("clinic", id);
  if (subscription === "active") {
    await platform.setSubscription({ clinicCode: code, status: "active", force: true });
  }
  return { code, id };
}
const mobile = () => seed.nextMobile();
/** A user created through the service, with a known password so tests can sign in. */
async function staff(
  clinicCode: string,
  roles: Parameters<typeof platform.createUser>[0]["roles"],
  initialPassword?: string,
) {
  const m = mobile();
  const r = await platform.createUser({
    clinicCode,
    fullName: "Test Person",
    mobile: m,
    roles,
    ...(initialPassword && { initialPassword }),
  });
  authIds.push(r.userId);
  seed.track("user", r.userId);
  return { ...r, mobile: m };
}
const audits = (clinicId: string, action: string) =>
  seed.admin`select * from app.audit_events where clinic_id = ${clinicId} and action = ${action} order by at`;
const row = async (id: string) => (await seed.admin`select * from app.users where id = ${id}`)[0];
const roles = async (id: string, status = "active") =>
  (
    await seed.admin`select role from app.clinic_memberships where user_id = ${id} and status = ${status}`
  )
    .map((r) => r.role as string)
    .sort();
const asApi = (token: string) =>
  app.inject({ url: "/v1/_t/any", headers: { authorization: `Bearer ${token}` } });

describe("clinic setup rows (P2)", () => {
  it("createClinic creates the clinic's settings row, once", async () => {
    const c = await clinic("inactive");
    await platform.createClinic({ id: c.id, code: c.code, name: `Clinic ${c.code}` });
    const rows = await seed.admin`select * from app.clinic_settings where clinic_id = ${c.id}`;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      default_reminder_channel: "whatsapp",
      version: 1,
      hours_version: 1,
    });
  });

  it("a doctor membership gets a profile with the same id; other roles get none", async () => {
    const c = await clinic("inactive");
    const doctor = await staff(c.code, ["doctor"]);
    const ownerDoctor = await staff(c.code, ["owner", "doctor"]);
    const receptionist = await staff(c.code, ["receptionist"]);
    const profiles = await seed.admin`
      select p.id, m.user_id, m.role from app.doctor_profiles p
      join app.clinic_memberships m on m.id = p.id and m.clinic_id = p.clinic_id
      where p.clinic_id = ${c.id}`;
    expect(profiles.map((p) => p.user_id).sort()).toEqual(
      [doctor.userId, ownerDoctor.userId].sort(),
    );
    expect(profiles.every((p) => p.role === "doctor")).toBe(true);
    expect(receptionist.userId).toBeTruthy();
  });

  it("addRole doctor creates the profile in the same step", async () => {
    const c = await clinic("inactive");
    const owner = await staff(c.code, ["owner"]);
    await platform.addRole({ mobile: owner.mobile, role: "doctor" });
    const rows = await seed.admin`
      select p.id from app.doctor_profiles p
      join app.clinic_memberships m on m.id = p.id
      where m.user_id = ${owner.userId} and m.role = 'doctor'`;
    expect(rows).toHaveLength(1);
  });
});

describe("createClinic", () => {
  it("starts inactive with setup incomplete, and audits it as platform_admin", async () => {
    const c = await clinic("inactive");
    const [r] = await seed.admin`select * from app.clinics where id = ${c.id}`;
    expect(r).toMatchObject({
      subscription_status: "inactive",
      setup_status: "setup_incomplete",
      timezone: "Asia/Kolkata",
      suspended_at: null,
    });
    const [ev] = await audits(c.id, "clinic.created");
    expect(ev).toMatchObject({
      actor_kind: "platform_admin",
      actor_user_id: null,
      actor_roles: [],
      request_id: REQUEST_ID,
      entity_id: c.id,
    });
  });
  it("is idempotent on id: a repeat returns the clinic and writes no second audit row", async () => {
    const c = await clinic("inactive");
    const again = await platform.createClinic({ id: c.id, code: c.code, name: "x" });
    expect(again).toEqual({ id: c.id, created: false });
    expect(await audits(c.id, "clinic.created")).toHaveLength(1);
  });
  it("rejects a duplicate code, a reused id with another code, and bad input", async () => {
    const c = await clinic("inactive");
    await expect(platform.createClinic({ code: c.code, name: "Dup" })).rejects.toThrow(
      /already taken/,
    );
    await expect(
      platform.createClinic({ id: c.id, code: `other-${run}`, name: "Dup" }),
    ).rejects.toThrow(/already used/);
    for (const bad of [
      { code: "A" },
      { code: "has space" },
      { code: "ok-code", name: "  " },
      { code: "ok-code", email: "nope" },
      { code: "ok-code", timezone: "Mars/Base" },
    ]) {
      await expect(platform.createClinic({ name: "N", ...bad })).rejects.toBeInstanceOf(
        PlatformError,
      );
    }
  });
});

describe("createUser", () => {
  it("creates a signable auth user, flags must-change, one membership per role, and audits", async () => {
    const c = await clinic();
    const u = await staff(c.code, ["owner", "doctor"]);
    expect(u.tempPassword).toMatch(/^[A-HJ-NP-Za-km-z2-9]{12}$/);
    expect(await gotrue.signIn(u.mobile, u.tempPassword)).toBeTruthy();
    expect(await row(u.userId)).toMatchObject({
      must_change_password: true,
      status: "active",
      mobile_e164: u.mobile,
    });
    expect(await roles(u.userId)).toEqual(["doctor", "owner"]);
    const [ev] = await audits(c.id, "user.created");
    expect(ev).toMatchObject({
      actor_kind: "platform_admin",
      actor_user_id: null,
      entity_id: u.userId,
      request_id: REQUEST_ID,
    });
    expect(ev?.after).toEqual({ roles: ["owner", "doctor"], mustChangePassword: true });
    expect(JSON.stringify(ev)).not.toContain(u.tempPassword);
  });
  it("accepts mobile formats and stores E.164", async () => {
    const c = await clinic();
    const m = mobile();
    const national = m.replace("+91", "");
    const r = await platform.createUser({
      clinicCode: c.code,
      fullName: "F",
      mobile: `${national.slice(0, 5)} ${national.slice(5)}`,
      roles: ["doctor"],
    });
    authIds.push(r.userId);
    seed.track("user", r.userId);
    expect(r.mobile).toBe(m);
  });
  it("allows owner+doctor but rejects other combinations before touching GoTrue", async () => {
    const c = await clinic();
    const m = mobile();
    await expect(
      platform.createUser({
        clinicCode: c.code,
        fullName: "F",
        mobile: m,
        roles: ["receptionist", "doctor"],
      }),
    ).rejects.toThrow(/not allowed/);
    await expect(
      platform.createUser({ clinicCode: c.code, fullName: "F", mobile: m, roles: [] }),
    ).rejects.toThrow(/not allowed/);
    await expect(gotrue.signIn(m)).rejects.toThrow(/invalid_credentials/); // nothing was created
  });
  it("rejects a second active receptionist", async () => {
    const c = await clinic();
    await staff(c.code, ["receptionist"]);
    await expect(
      platform.createUser({
        clinicCode: c.code,
        fullName: "F",
        mobile: mobile(),
        roles: ["receptionist"],
      }),
    ).rejects.toThrow(/already has an active receptionist/);
  });
  it("rejects a duplicate mobile, including in another clinic (a user belongs to one clinic)", async () => {
    const a = await clinic();
    const b = await clinic();
    const u = await staff(a.code, ["doctor"]);
    await expect(
      platform.createUser({
        clinicCode: a.code,
        fullName: "F",
        mobile: u.mobile,
        roles: ["owner"],
      }),
    ).rejects.toMatchObject({ reason: "mobile_registered" });
    await expect(
      platform.createUser({
        clinicCode: b.code,
        fullName: "F",
        mobile: u.mobile,
        roles: ["doctor"],
      }),
    ).rejects.toMatchObject({ reason: "mobile_registered" });
  });
  it("rejects an unknown clinic and an invalid mobile", async () => {
    await expect(
      platform.createUser({
        clinicCode: `none-${run}`,
        fullName: "F",
        mobile: mobile(),
        roles: ["doctor"],
      }),
    ).rejects.toMatchObject({ kind: "not_found" });
    const c = await clinic();
    await expect(
      platform.createUser({
        clinicCode: c.code,
        fullName: "F",
        mobile: "12345",
        roles: ["doctor"],
      }),
    ).rejects.toMatchObject({ kind: "invalid" });
  });
  it("compensation: a DB failure after the GoTrue user exists deletes the GoTrue user again", async () => {
    const c = await clinic();
    const m = mobile();
    let createdId = "";
    const sabotaged: AdminAuth = {
      ...authAdmin,
      async createUser(input) {
        const r = await authAdmin.createUser(input);
        createdId = r.id;
        // make the app insert fail afterwards: the same primary key is already taken
        await seed.admin`insert into app.users (id, full_name, mobile_e164) values (${r.id}, 'Blocker', ${mobile()})`;
        seed.track("user", r.id);
        return r;
      },
    };
    const p = createPlatform({ auth: sabotaged, requestId: REQUEST_ID });
    await expect(
      p.createUser({ clinicCode: c.code, fullName: "F", mobile: m, roles: ["doctor"] }),
    ).rejects.toThrow();
    expect(createdId).not.toBe("");
    expect(await authAdmin.getUser(createdId)).toBeNull(); // no auth user left behind
    await expect(gotrue.signIn(m)).rejects.toThrow(/invalid_credentials/);
    expect(await audits(c.id, "user.created")).toHaveLength(0);
  });
  it("initialPassword (dev/test) sets a known password and skips the forced change", async () => {
    const c = await clinic();
    const u = await staff(c.code, ["doctor"], "Known1234pw");
    expect(await gotrue.signIn(u.mobile, "Known1234pw")).toBeTruthy();
    expect((await row(u.userId))?.must_change_password).toBe(false);
    await expect(
      platform.createUser({
        clinicCode: c.code,
        fullName: "F",
        mobile: mobile(),
        roles: ["doctor"],
        initialPassword: "weak",
      }),
    ).rejects.toMatchObject({ kind: "invalid" });
  });
});

describe("addRole", () => {
  it("adds doctor to an owner (an allowed pair) and audits before/after", async () => {
    const c = await clinic();
    const u = await staff(c.code, ["owner"]);
    expect(await platform.addRole({ mobile: u.mobile, role: "doctor" })).toEqual({ changed: true });
    expect(await roles(u.userId)).toEqual(["doctor", "owner"]);
    const [ev] = await audits(c.id, "user.role_added");
    expect(ev).toMatchObject({
      entity_id: u.userId,
      before: { roles: ["owner"] },
      after: { roles: ["owner", "doctor"] },
    });
    expect(await platform.addRole({ mobile: u.mobile, role: "doctor" })).toEqual({
      changed: false,
    });
  });
  it("rejects role sets outside the allowlist and unknown users", async () => {
    const c = await clinic();
    const r = await staff(c.code, ["receptionist"]);
    await expect(platform.addRole({ mobile: r.mobile, role: "doctor" })).rejects.toThrow(
      /not allowed/,
    );
    await expect(platform.addRole({ mobile: mobile(), role: "doctor" })).rejects.toMatchObject({
      kind: "not_found",
    });
  });
});

describe("resetPassword", () => {
  it("sets a new temp password, forces a change, and invalidates the old password", async () => {
    const c = await clinic();
    const u = await staff(c.code, ["doctor"], "Known1234pw");
    const r = await platform.resetPassword({ mobile: u.mobile });
    expect(await gotrue.signIn(u.mobile, r.tempPassword)).toBeTruthy();
    await expect(gotrue.signIn(u.mobile, "Known1234pw")).rejects.toThrow(/invalid_credentials/);
    expect((await row(u.userId))?.must_change_password).toBe(true);
    const [ev] = await audits(c.id, "user.password_reset");
    expect(ev).toMatchObject({ entity_id: u.userId, after: { mustChangePassword: true } });
    expect(JSON.stringify(ev)).not.toContain(r.tempPassword);
  });
  it("signs out existing sessions: access tokens issued before the reset are refused", async () => {
    const c = await clinic();
    const u = await staff(c.code, ["doctor"], "Known1234pw");
    const old = await gotrue.signIn(u.mobile, "Known1234pw");
    expect((await asApi(old)).statusCode).toBe(200);
    await new Promise((r) => setTimeout(r, 6_000)); // past the 5 s clock-skew leeway
    const r = await platform.resetPassword({ mobile: u.mobile });
    expect((await row(u.userId))?.tokens_valid_after).toBeInstanceOf(Date);
    const refused = await asApi(old);
    expect([refused.statusCode, refused.json().code]).toEqual([401, "unauthorized"]);
    // a token issued after the reset passes revocation (and is then asked to change the password)
    const fresh = await asApi(await gotrue.signIn(u.mobile, r.tempPassword));
    expect([fresh.statusCode, fresh.json().code]).toEqual([403, "password_change_required"]);
  });
  it("rolls the DB change back when the GoTrue call fails", async () => {
    const c = await clinic();
    const u = await staff(c.code, ["doctor"], "Known1234pw");
    const failing = createPlatform({
      auth: {
        ...authAdmin,
        updateUser: async () => {
          throw new Error("gotrue down");
        },
      },
      requestId: REQUEST_ID,
    });
    await expect(failing.resetPassword({ mobile: u.mobile })).rejects.toThrow("gotrue down");
    expect((await row(u.userId))?.must_change_password).toBe(false);
    expect(await audits(c.id, "user.password_reset")).toHaveLength(0);
    expect((await row(u.userId))?.tokens_valid_after).toBeNull(); // tokens stay valid too
    expect(await gotrue.signIn(u.mobile, "Known1234pw")).toBeTruthy(); // password unchanged
  });
});

describe("deactivate / reactivate", () => {
  it("blocks sign-in and the API immediately, and reactivation restores both", async () => {
    const c = await clinic();
    const u = await staff(c.code, ["doctor"], "Known1234pw");
    const token = await gotrue.signIn(u.mobile, "Known1234pw");
    expect((await asApi(token)).statusCode).toBe(200);

    expect(await platform.deactivateUser({ mobile: u.mobile })).toEqual({ changed: true });
    expect(await row(u.userId)).toMatchObject({ status: "deactivated" });
    expect(await roles(u.userId, "deactivated")).toEqual(["doctor"]);
    const blocked = await asApi(token); // same token, still cryptographically valid
    expect([blocked.statusCode, blocked.json().code]).toEqual([403, "account_deactivated"]);
    await expect(gotrue.signIn(u.mobile, "Known1234pw")).rejects.toThrow(/user_banned/);
    expect(await platform.deactivateUser({ mobile: u.mobile })).toEqual({ changed: false }); // re-run is safe

    expect(await platform.reactivateUser({ mobile: u.mobile })).toEqual({ changed: true });
    expect(await row(u.userId)).toMatchObject({ status: "active", deactivated_at: null });
    expect((await asApi(await gotrue.signIn(u.mobile, "Known1234pw"))).statusCode).toBe(200);
    expect((await audits(c.id, "user.deactivated"))[0]).toMatchObject({
      actor_kind: "platform_admin",
      entity_id: u.userId,
    });
    expect(await audits(c.id, "user.reactivated")).toHaveLength(1);
  });
  it("reports a failed ban as partial, with access already blocked in the DB", async () => {
    const c = await clinic();
    const u = await staff(c.code, ["doctor"], "Known1234pw");
    const failing = createPlatform({
      auth: {
        ...authAdmin,
        updateUser: async () => {
          throw new Error("gotrue down");
        },
      },
      requestId: REQUEST_ID,
    });
    await expect(failing.deactivateUser({ mobile: u.mobile })).rejects.toMatchObject({
      kind: "partial",
    });
    expect(await row(u.userId)).toMatchObject({ status: "deactivated" });
    await platform.deactivateUser({ mobile: u.mobile }); // re-run applies the ban
    await expect(gotrue.signIn(u.mobile, "Known1234pw")).rejects.toThrow(/user_banned/);
  });
  it("refuses to reactivate into a second active receptionist", async () => {
    const c = await clinic();
    const first = await staff(c.code, ["receptionist"]);
    await platform.deactivateUser({ mobile: first.mobile });
    await staff(c.code, ["receptionist"]); // the seat is free again
    await expect(platform.reactivateUser({ mobile: first.mobile })).rejects.toMatchObject({
      kind: "conflict",
    });
  });
});

describe("activation needs a complete setup (P2)", () => {
  /** A clinic that satisfies every checklist item, built the way the owner would. */
  async function readyClinic() {
    const c = await clinic("inactive");
    await staff(c.code, ["owner"]);
    const doctor = await staff(c.code, ["doctor"]);
    await seed.admin`update app.clinics set address = '1 Road', city = 'Pune', primary_phone = '+912012345678' where id = ${c.id}`;
    await seed.admin`insert into app.clinic_hours (id, clinic_id, weekday, opens_at, closes_at, created_by)
      values (${newId()}, ${c.id}, 1, '09:00', '17:00', ${doctor.userId})`;
    const [profile] =
      await seed.admin`select id from app.doctor_profiles where clinic_id = ${c.id}`;
    await seed.admin`insert into app.doctor_schedule_blocks (id, clinic_id, doctor_id, weekday, starts_at, ends_at, created_by)
      values (${newId()}, ${c.id}, ${profile?.id}, 1, '09:00', '12:00', ${doctor.userId})`;
    // Last, because creating a user is what re-evaluates the checklist after the SQL above.
    await staff(c.code, ["receptionist"]);
    return c;
  }
  const setupStatus = async (id: string) =>
    (
      await seed.admin`select setup_status, subscription_status from app.clinics where id = ${id}`
    )[0];

  it("refuses an incomplete clinic, names what is missing, and changes nothing", async () => {
    const c = await clinic("inactive");
    await staff(c.code, ["owner"]);
    await expect(
      platform.setSubscription({ clinicCode: c.code, status: "active" }),
    ).rejects.toMatchObject({
      kind: "invalid",
      message: expect.stringMatching(
        /missing: clinic_profile, doctor, receptionist, clinic_hours.*--force/,
      ),
    });
    expect(await setupStatus(c.id)).toMatchObject({
      setup_status: "setup_incomplete",
      subscription_status: "inactive",
    });
  });

  it("--force activates anyway and records that it did, with what was missing", async () => {
    const c = await clinic("inactive");
    const r = await platform.setSubscription({ clinicCode: c.code, status: "active", force: true });
    expect(r).toMatchObject({ changed: true, forced: true });
    expect(r.missing.length).toBeGreaterThan(0);
    expect(await setupStatus(c.id)).toMatchObject({
      setup_status: "active",
      subscription_status: "active",
    });
    const [event] = await audits(c.id, "clinic.subscription_changed");
    expect(event?.after).toMatchObject({ subscriptionStatus: "active", forced: true });
  });

  it("activates a complete clinic without --force, and setup_status becomes active", async () => {
    const c = await readyClinic();
    expect((await setupStatus(c.id))?.setup_status).toBe("pending_activation");
    const r = await platform.setSubscription({ clinicCode: c.code, status: "active" });
    expect(r).toMatchObject({ changed: true, forced: false, missing: [] });
    expect((await setupStatus(c.id))?.setup_status).toBe("active");
    expect((await audits(c.id, "clinic.setup_status_changed")).at(-1)?.after).toEqual({
      setupStatus: "active",
    });
  });

  it("deactivating the subscription puts setup_status back to what the checklist says", async () => {
    const c = await readyClinic();
    await platform.setSubscription({ clinicCode: c.code, status: "active" });
    await platform.setSubscription({ clinicCode: c.code, status: "inactive" });
    expect((await setupStatus(c.id))?.setup_status).toBe("pending_activation");
  });

  it("the user commands keep setup_status in step: removing the receptionist reopens setup", async () => {
    const c = await readyClinic();
    expect((await setupStatus(c.id))?.setup_status).toBe("pending_activation");
    const [rec] = await seed.admin`select u.mobile_e164 from app.users u
      join app.clinic_memberships m on m.user_id = u.id
      where m.clinic_id = ${c.id} and m.role = 'receptionist'`;
    await platform.deactivateUser({ mobile: rec?.mobile_e164 });
    expect((await setupStatus(c.id))?.setup_status).toBe("setup_incomplete");
    await platform.reactivateUser({ mobile: rec?.mobile_e164 });
    expect((await setupStatus(c.id))?.setup_status).toBe("pending_activation");
  });
});

describe("subscription, suspend, reinstate", () => {
  it("each writes an audit row as platform_admin with before and after, and is idempotent", async () => {
    const c = await clinic("inactive");
    expect(
      await platform.setSubscription({ clinicCode: c.code, status: "active", force: true }),
    ).toMatchObject({ changed: true });
    expect(
      await platform.setSubscription({ clinicCode: c.code, status: "active", force: true }),
    ).toMatchObject({ changed: false });
    await platform.suspend({ clinicCode: c.code, reason: "unpaid" });
    await expect(platform.suspend({ clinicCode: c.code, reason: "again" })).rejects.toMatchObject({
      kind: "conflict",
    });
    expect(await platform.reinstate({ clinicCode: c.code })).toEqual({ changed: true });
    expect(await platform.reinstate({ clinicCode: c.code })).toEqual({ changed: false });

    const [sub] = await audits(c.id, "clinic.subscription_changed");
    expect(sub).toMatchObject({
      actor_kind: "platform_admin",
      before: { subscriptionStatus: "inactive" },
      after: { subscriptionStatus: "active" },
    });
    const [sus] = await audits(c.id, "clinic.suspended");
    expect(sus).toMatchObject({
      actor_kind: "platform_admin",
      after: { suspensionReason: "unpaid" },
    });
    const [rein] = await audits(c.id, "clinic.reinstated");
    expect(rein).toMatchObject({
      actor_kind: "platform_admin",
      after: { suspendedAt: null, suspensionReason: null },
    });
    const [r] =
      await seed.admin`select suspended_at, suspension_reason, version from app.clinics where id = ${c.id}`;
    expect(r).toMatchObject({ suspended_at: null, suspension_reason: null });
    expect(r?.version).toBeGreaterThan(1);
  });
  it("takes effect on the very next request of a signed-in user", async () => {
    const c = await clinic();
    const u = await staff(c.code, ["doctor"], "Known1234pw");
    const token = await gotrue.signIn(u.mobile, "Known1234pw");
    expect((await asApi(token)).statusCode).toBe(200);
    await platform.setSubscription({ clinicCode: c.code, status: "inactive" });
    expect((await asApi(token)).json().code).toBe("clinic_inactive");
    await platform.setSubscription({ clinicCode: c.code, status: "active", force: true });
    await platform.suspend({ clinicCode: c.code, reason: "test" });
    expect((await asApi(token)).json().code).toBe("clinic_inactive");
    await platform.reinstate({ clinicCode: c.code });
    expect((await asApi(token)).statusCode).toBe(200);
  });
  it("rejects an unknown clinic and a blank reason", async () => {
    await expect(
      platform.setSubscription({ clinicCode: `none-${run}`, status: "active", force: true }),
    ).rejects.toMatchObject({ kind: "not_found" });
    const c = await clinic();
    await expect(platform.suspend({ clinicCode: c.code, reason: "  " })).rejects.toMatchObject({
      kind: "invalid",
    });
  });
});

describe("showClinic", () => {
  it("lists members and flags an app user whose auth user is missing", async () => {
    const c = await clinic();
    const a = await staff(c.code, ["owner", "doctor"]);
    const b = await staff(c.code, ["receptionist"]);
    await authAdmin.deleteUser(b.userId);
    const s = await platform.showClinic({ clinicCode: c.code });
    expect(s.clinic).toMatchObject({ id: c.id, subscriptionStatus: "active" });
    expect(s.members.map((m) => m.userId).sort()).toEqual([a.userId, b.userId].sort());
    expect(
      s.members
        .find((m) => m.userId === a.userId)
        ?.roles.map((r) => r.role)
        .sort(),
    ).toEqual(["doctor", "owner"]);
    expect(s.missingAuth).toEqual([b.userId]);
    expect(loginEmailFor(b.mobile as MobileE164)).toContain("@");
  });
  it("does not show another clinic's members", async () => {
    const a = await clinic();
    const b = await clinic();
    const ub = await staff(b.code, ["doctor"]);
    const s = await platform.showClinic({ clinicCode: a.code });
    expect(s.members.map((m) => m.userId)).not.toContain(ub.userId);
  });
});
