import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { newId, Problem } from "@oneswasth/shared";
import { afterAll, describe, expect, it } from "vitest";
import { createAuthClient } from "../../src/lib/supabase-auth";
import { URLS } from "./env";
import { gotrue } from "./helpers/gotrue";
import { rawSeed } from "./helpers/raw-seed";
import { useApiSuite } from "./helpers/suite";

/**
 * The P2 exit scenario, end to end: a clinic made with the admin CLI is set up through the API
 * by its owner, activated with the CLI, and every change shows up in the audit log, in order.
 * One ordered story, so the `it`s share state on purpose.
 */
const exec = promisify(execFile);
const apiDir = fileURLToPath(new URL("../..", import.meta.url));
const suite = useApiSuite();
// Rows made through the CLI (a separate process), tracked here so they are removed afterwards.
const seed = rawSeed();
const authAdmin = createAuthClient({ url: URLS.supabaseUrl, secretKey: URLS.secretKey }).admin;
afterAll(async () => {
  await seed.cleanup();
  await Promise.all(
    Object.values(people).map(
      (p) => p.userId && authAdmin.deleteUser(p.userId).catch(() => undefined),
    ),
  );
});
const run = Math.floor(Math.random() * 1e6).toString(36);
const code = `flow${run}`;
const NEW_PASSWORD = "Flow1234pass";

async function cli(args: string[]) {
  const env = {
    ...process.env,
    APP_ENV: "local",
    DATABASE_URL_API: URLS.api,
    SUPABASE_URL: URLS.supabaseUrl,
    SUPABASE_SECRET_KEY: URLS.secretKey,
    LOG_LEVEL: "silent",
  };
  try {
    const r = await exec(process.execPath, ["--import", "tsx", "src/cli/index.ts", ...args], {
      cwd: apiDir,
      env,
    });
    return { code: 0, out: r.stdout, err: r.stderr };
  } catch (e) {
    const x = e as { code?: number; stdout?: string; stderr?: string };
    return { code: x.code ?? 1, out: x.stdout ?? "", err: x.stderr ?? "" };
  }
}

type Person = { name: string; mobile: string; userId: string; token: string };
const people: Record<"owner" | "doctor" | "receptionist", Person> = {
  owner: { name: "Flow Owner", mobile: "", userId: "", token: "" },
  doctor: { name: "Flow Doctor", mobile: "", userId: "", token: "" },
  receptionist: { name: "Flow Reception", mobile: "", userId: "", token: "" },
};
let clinicId = "";
let doctorId = "";

const api = (
  who: keyof typeof people,
  method: "GET" | "PATCH" | "POST",
  url: string,
  payload?: object,
) =>
  suite.app.inject({
    method,
    url,
    remoteAddress: `10.9.0.${Object.keys(people).indexOf(who) + 1}`,
    headers: { authorization: `Bearer ${people[who].token}` },
    ...(payload ? { payload } : {}),
  });
const ok = async (res: Promise<{ statusCode: number; json(): unknown }>) => {
  const r = await res;
  expect(r.statusCode, JSON.stringify(r.json())).toBeLessThan(300);
  // biome-ignore lint/suspicious/noExplicitAny: one helper reads the JSON of many different response shapes
  return r.json() as Record<string, any>;
};
const problemCode = (res: { json(): unknown }) => Problem.parse(res.json()).code;
const week = [1, 2, 3, 4, 5, 6].map((weekday) => ({
  weekday,
  opensAt: "09:00",
  closesAt: "18:00",
}));
const nextMonth = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

describe("the clinic is created and staffed with the admin CLI", () => {
  it("clinic:create, then user:create for an owner, a doctor and a receptionist", async () => {
    const made = await cli(["clinic:create", "--code", code, "--name", "Flow Clinic"]);
    expect(made.code).toBe(0);
    clinicId = /id: ([0-9a-f-]{36})/.exec(made.out)?.[1] ?? "";
    expect(clinicId).not.toBe("");
    seed.track("clinic", clinicId);

    for (const [role, person] of Object.entries(people)) {
      person.mobile = seed.nextMobile();
      const r = await cli([
        "user:create",
        "--clinic",
        code,
        "--name",
        person.name,
        "--mobile",
        person.mobile,
        "--role",
        role,
      ]);
      expect(r.code, r.err).toBe(0);
      person.userId = /Created user ([0-9a-f-]{36})/.exec(r.out)?.[1] ?? "";
      seed.track("user", person.userId);
      // first login: sign in with the temporary password and choose a new one
      const temp = /temporary password: (\S{12})\b/.exec(r.out)?.[1] as string;
      const first = await gotrue.signIn(person.mobile, temp);
      person.token = first;
      const changed = await api(role as keyof typeof people, "POST", "/v1/me/password", {
        currentPassword: temp,
        newPassword: NEW_PASSWORD,
      });
      expect(changed.statusCode).toBe(204);
      person.token = await gotrue.signIn(person.mobile, NEW_PASSWORD);
    }
  }, 120_000);

  it("the clinic starts inactive with setup incomplete", async () => {
    const [row] = await suite.fx
      .admin`select subscription_status, setup_status from app.clinics where id = ${clinicId}`;
    expect(row).toMatchObject({
      subscription_status: "inactive",
      setup_status: "setup_incomplete",
    });
  });
});

describe("while the clinic is inactive", () => {
  it("only the owner gets in; the doctor and receptionist see the inactive screen", async () => {
    expect((await api("owner", "GET", "/v1/clinic")).statusCode).toBe(200);
    for (const who of ["doctor", "receptionist"] as const) {
      const res = await api(who, "GET", "/v1/clinic");
      expect([res.statusCode, problemCode(res)]).toEqual([403, "clinic_inactive"]);
    }
  });

  it("the checklist shows what the CLI already did and what is left", async () => {
    const s = await ok(api("owner", "GET", "/v1/clinic/setup"));
    expect(s.status).toBe("setup_incomplete");
    expect(
      Object.fromEntries(s.items.map((i: { item: string; done: boolean }) => [i.item, i.done])),
    ).toEqual({
      clinic_profile: false,
      owner_account: true,
      doctor: false,
      receptionist: true,
      clinic_hours: false,
    });
  });

  it("the owner fills in the profile, contact settings, hours and a holiday", async () => {
    const clinic = await ok(api("owner", "GET", "/v1/clinic"));
    await ok(
      api("owner", "PATCH", "/v1/clinic", {
        expectedVersion: clinic.version,
        address: "12 MG Road",
        city: "Pune",
        primaryPhoneE164: "+912012345678",
        email: "care@example.com",
      }),
    );
    await ok(
      api("owner", "PATCH", "/v1/clinic/settings", {
        expectedVersion: clinic.settings.version,
        receptionPhoneE164: "+912012345679",
        defaultReminderChannel: "sms",
      }),
    );
    const hours = await ok(
      api("owner", "PATCH", "/v1/clinic/hours", { expectedVersion: 1, weekly: week }),
    );
    expect(hours.weekly).toHaveLength(6);
    const holiday = await api("owner", "POST", "/v1/clinic/date-exceptions", {
      id: newId(),
      date: nextMonth,
      kind: "closed",
      note: "Founders day",
    });
    expect(holiday.statusCode).toBe(201);
    expect((await ok(api("owner", "GET", "/v1/clinic/setup"))).status).toBe("setup_incomplete"); // no doctor schedule yet
  });

  it("the owner sets the doctor's profile and schedule, which completes the checklist", async () => {
    const list = await ok(api("owner", "GET", "/v1/doctors"));
    expect(list.items).toHaveLength(1);
    doctorId = list.items[0].id;
    const detail = await ok(api("owner", "GET", `/v1/doctors/${doctorId}`));
    await ok(
      api("owner", "PATCH", `/v1/doctors/${doctorId}`, {
        expectedVersion: detail.version,
        specialization: "General medicine",
        room: "Room 1",
        slotMinutes: 15,
      }),
    );
    const scheduled = await ok(
      api("owner", "PATCH", `/v1/doctors/${doctorId}/schedule`, {
        expectedVersion: detail.version + 1,
        blocks: week.map((w) => ({ weekday: w.weekday, startsAt: "10:00", endsAt: "14:00" })),
      }),
    );
    expect(scheduled.blocks).toHaveLength(6);

    const s = await ok(api("owner", "GET", "/v1/clinic/setup"));
    expect([s.status, s.isComplete]).toEqual(["pending_activation", true]);
    expect((await ok(api("owner", "GET", "/v1/clinic"))).setupStatus).toBe("pending_activation");
  });

  it("the receptionist is still held back: setup complete does not mean active", async () => {
    expect(problemCode(await api("receptionist", "GET", "/v1/clinic"))).toBe("clinic_inactive");
  });
});

describe("activation with the CLI", () => {
  it("clinic:show reports the setup state", async () => {
    const r = await cli(["clinic:show", "--clinic", code]);
    expect(r.out).toMatch(/setup:\s+pending_activation/);
  });

  it("clinic:subscription active needs no --force now, and makes the clinic active", async () => {
    const r = await cli(["clinic:subscription", "--clinic", code, "--status", "active"]);
    expect(r.code, r.err).toBe(0);
    expect(r.out).toMatch(/now active/);
    expect(r.out).not.toMatch(/WARNING/);
    const [row] = await suite.fx
      .admin`select subscription_status, setup_status from app.clinics where id = ${clinicId}`;
    expect(row).toMatchObject({ subscription_status: "active", setup_status: "active" });
  });

  it("the doctor and receptionist now see the clinic, view-only", async () => {
    for (const who of ["doctor", "receptionist"] as const) {
      const clinic = await ok(api(who, "GET", "/v1/clinic"));
      expect(clinic).toMatchObject({ name: "Flow Clinic", city: "Pune", setupStatus: "active" });
      expect((await ok(api(who, "GET", "/v1/clinic/hours"))).weekly).toHaveLength(6);
      expect((await ok(api(who, "GET", "/v1/doctors"))).items).toHaveLength(1);
      const edit = await api(who, "PATCH", "/v1/clinic", {
        expectedVersion: clinic.version,
        city: "Mumbai",
      });
      expect([edit.statusCode, problemCode(edit)]).toEqual([403, "forbidden"]);
    }
  });
});

describe("after activation", () => {
  it("the owner previews, deactivates and reactivates the doctor; the doctor is blocked in between", async () => {
    const impact = await ok(api("owner", "GET", `/v1/doctors/${doctorId}/deactivation-impact`));
    expect(impact).toEqual({
      activeDoctorsAfter: 0,
      setupBecomesIncomplete: true,
      isSelf: false,
      weeklyBlocksKept: 6,
      waitingVisits: 0,
      consultingVisits: 0,
      upcomingAppointments: 0,
      activeFollowUps: 0,
    });

    expect((await api("owner", "POST", `/v1/doctors/${doctorId}/deactivate`)).statusCode).toBe(200);
    const blocked = await api("doctor", "GET", "/v1/me");
    expect([blocked.statusCode, problemCode(blocked)]).toEqual([403, "forbidden"]);
    // the clinic stays active; only the checklist and status reflect the gap
    expect(
      (await ok(api("owner", "GET", "/v1/clinic/setup"))).items.find(
        (i: { item: string }) => i.item === "doctor",
      ).done,
    ).toBe(false);

    expect((await api("owner", "POST", `/v1/doctors/${doctorId}/reactivate`)).statusCode).toBe(200);
    expect((await api("doctor", "GET", "/v1/me")).statusCode).toBe(200);
  });
});

describe("the audit log", () => {
  it("has one row per change, in order, with the right actor, and no personal data", async () => {
    const rows = await suite.fx.admin`
      select action, actor_kind, actor_user_id, before, after
      from app.audit_events where clinic_id = ${clinicId} order by at, id`;
    const actions = rows
      .map((r) => r.action as string)
      .filter((a) => a !== "user.password_changed");
    expect(actions).toEqual([
      "clinic.created",
      "user.created",
      "user.created",
      "user.created",
      "clinic.profile_updated",
      "clinic.settings_updated",
      "clinic.hours_updated",
      "clinic.date_exception_added",
      "doctor.profile_updated",
      "doctor.schedule_updated",
      "clinic.setup_status_changed", // setup_incomplete -> pending_activation
      "clinic.subscription_changed",
      "clinic.setup_status_changed", // pending_activation -> active
      "membership.deactivated",
      "membership.reactivated",
    ]);

    const byAction = (a: string) => rows.filter((r) => r.action === a);
    for (const a of ["clinic.created", "user.created", "clinic.subscription_changed"]) {
      expect(
        byAction(a).every((r) => r.actor_kind === "platform_admin"),
        a,
      ).toBe(true);
    }
    for (const a of [
      "clinic.profile_updated",
      "clinic.hours_updated",
      "doctor.schedule_updated",
      "membership.deactivated",
    ]) {
      expect(
        byAction(a).every(
          (r) => r.actor_kind === "user" && r.actor_user_id === people.owner.userId,
        ),
        a,
      ).toBe(true);
    }
    expect(byAction("clinic.setup_status_changed").map((r) => r.after)).toEqual([
      { setupStatus: "pending_activation" },
      { setupStatus: "active" },
    ]);

    const everything = JSON.stringify(rows);
    for (const p of Object.values(people)) {
      expect(everything).not.toContain(p.mobile);
      expect(everything).not.toContain(p.name);
    }
    expect(everything).not.toContain("Founders day"); // free text stays out of the trail
  });
});
