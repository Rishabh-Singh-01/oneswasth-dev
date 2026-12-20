import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, describe, expect, it } from "vitest";
import { createAuthClient } from "../../src/lib/supabase-auth";
import { URLS } from "./env";
import { gotrue } from "./helpers/gotrue";
import { rawSeed } from "./helpers/raw-seed";

const exec = promisify(execFile);
const apiDir = fileURLToPath(new URL("../..", import.meta.url));
const seed = rawSeed();
const authAdmin = createAuthClient({ url: URLS.supabaseUrl, secretKey: URLS.secretKey }).admin;
const authIds: string[] = [];
const run = Math.floor(Math.random() * 1e6).toString(36);

/** Run the real CLI as a child process with an explicit env (no .env file is loaded). */
async function cli(args: string[], env: Record<string, string> = {}) {
  const full = {
    ...process.env,
    APP_ENV: "local",
    DATABASE_URL_API: URLS.api,
    SUPABASE_URL: URLS.supabaseUrl,
    SUPABASE_SECRET_KEY: URLS.secretKey,
    LOG_LEVEL: "silent",
    ...env,
  };
  try {
    const r = await exec(process.execPath, ["--import", "tsx", "src/cli/index.ts", ...args], {
      cwd: apiDir,
      env: full,
    });
    return { code: 0, out: r.stdout, err: r.stderr };
  } catch (e) {
    const x = e as { code?: number; stdout?: string; stderr?: string };
    return { code: x.code ?? 1, out: x.stdout ?? "", err: x.stderr ?? "" };
  }
}

afterAll(async () => {
  await seed.cleanup();
  await Promise.all(authIds.map((id) => authAdmin.deleteUser(id).catch(() => undefined)));
});

describe("admin CLI (real process)", () => {
  const code = `cli${run}`;
  const mobile = seed.nextMobile();
  let clinicId = "";

  it("clinic:create prints the id", async () => {
    const r = await cli(["clinic:create", "--code", code, "--name", "CLI Clinic"]);
    expect(r.code).toBe(0);
    clinicId = /id: ([0-9a-f-]{36})/.exec(r.out)?.[1] ?? "";
    expect(clinicId).not.toBe("");
    seed.track("clinic", clinicId);
  });

  it("user:create prints a working temporary password once, with the hand-over reminder", async () => {
    const r = await cli([
      "user:create",
      "--clinic",
      code,
      "--name",
      "Cli Person",
      "--mobile",
      mobile,
      "--role",
      "owner",
      "--role",
      "doctor",
    ]);
    expect(r.code).toBe(0);
    const pw = /temporary password: (\S{12})\b/.exec(r.out)?.[1];
    expect(pw).toBeTruthy();
    expect(r.out).toMatch(/shown only once/);
    expect(r.out.match(new RegExp(pw as string, "g"))).toHaveLength(1);
    expect(r.err).not.toContain(pw as string);
    const id = /Created user ([0-9a-f-]{36})/.exec(r.out)?.[1] as string;
    authIds.push(id);
    seed.track("user", id);
    expect(await gotrue.signIn(mobile, pw as string)).toBeTruthy();
  });

  it("clinic:show lists the member with roles and the must-change flag", async () => {
    const r = await cli(["clinic:show", "--clinic", code]);
    expect(r.code).toBe(0);
    expect(r.out).toContain(`clinic ${code}`);
    expect(r.out).toContain(mobile);
    expect(r.out).toMatch(/\[owner, doctor\]/);
    expect(r.out).toContain("must-change-password");
  });

  it("clinic:subscription active refuses an incomplete setup and says why", async () => {
    const r = await cli(["clinic:subscription", "--clinic", code, "--status", "active"]);
    expect(r.code).not.toBe(0);
    expect(r.err + r.out).toMatch(/Setup is incomplete \(missing: .*clinic_profile.*--force/);
  });

  it("clinic:subscription, suspend and reinstate report what changed", async () => {
    const forced = await cli([
      "clinic:subscription",
      "--clinic",
      code,
      "--status",
      "active",
      "--force",
    ]);
    expect(forced.out).toMatch(/now active/);
    expect(forced.out).toMatch(/WARNING: activated with setup incomplete/);
    expect(
      (await cli(["clinic:subscription", "--clinic", code, "--status", "active"])).out,
    ).toMatch(/nothing changed/);
    expect((await cli(["clinic:suspend", "--clinic", code, "--reason", "test"])).code).toBe(0);
    expect((await cli(["clinic:reinstate", "--clinic", code])).out).toMatch(/Reinstated/);
  });

  it("fails with a message and exit code 1 on bad input, never a stack trace", async () => {
    const badRole = await cli([
      "user:create",
      "--clinic",
      code,
      "--name",
      "X",
      "--mobile",
      mobile,
      "--role",
      "janitor",
    ]);
    expect(badRole.code).toBe(1);
    expect(badRole.err).toMatch(/must be one of/);
    const noClinic = await cli(["clinic:show", "--clinic", `missing-${run}`]);
    expect(noClinic.code).toBe(1);
    expect(noClinic.err).toMatch(/No clinic with code/);
    expect(noClinic.err).not.toMatch(/\bat .*\.ts:\d+/);
  });

  it("refuses a non-local target without --yes, and writes nothing", async () => {
    const stagingCode = `stg${run}`;
    const r = await cli(["clinic:create", "--code", stagingCode, "--name", "S"], {
      APP_ENV: "staging",
    });
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/Target: staging/);
    expect(r.err).toMatch(/Aborted/);
    expect(await seed.admin`select 1 from app.clinics where code = ${stagingCode}`).toHaveLength(0);

    const ok = await cli(["clinic:create", "--code", stagingCode, "--name", "S", "--yes"], {
      APP_ENV: "staging",
    });
    expect(ok.code).toBe(0);
    const id = /id: ([0-9a-f-]{36})/.exec(ok.out)?.[1] as string;
    seed.track("clinic", id);
  });

  it("does not require the confirmation for read-only commands on any target", async () => {
    const r = await cli(["clinic:show", "--clinic", code], { APP_ENV: "staging" });
    expect(r.code).toBe(0);
  });

  it("audit rows from one CLI run share a cli- request id", async () => {
    const rows =
      await seed.admin`select distinct request_id from app.audit_events where clinic_id = ${clinicId} and action in ('user.created')`;
    expect(rows[0]?.request_id).toMatch(/^cli-[0-9a-f-]{36}$/);
  });
});
