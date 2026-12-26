import type { Role, SubscriptionStatus, UserStatus } from "@oneswasth/shared";
import { createAuthClient } from "../../../src/lib/supabase-auth";
import { createPlatform } from "../../../src/modules/platform";
import { URLS } from "../env";
import { gotrue } from "./gotrue";
import { rawSeed } from "./raw-seed";

/** The password every fixture user gets unless they are meant to still hold a temporary one. */
const FIXTURE_PASSWORD = "Fixture1234pw";

type FixtureUser = {
  id: string;
  mobile: string;
  roles: Role[];
  /** The password to sign in with (the temporary one when `mustChange` was requested). */
  password: string;
  /** A real GoTrue access token, taken when the user was created (so also for users deactivated later). */
  token: string;
  /** Membership row ids, one per role. */
  membershipIds: string[];
};

export type FixtureClinic<K extends string> = {
  id: string;
  code: string;
  users: Record<K, FixtureUser>;
};

type UserSpec = {
  roles: Role[];
  status?: UserStatus;
  /** Leave the temporary password in place, so the user must change it first. */
  mustChange?: boolean;
};

/**
 * Test data built on the platform services (the same code the admin CLI runs), so these suites
 * also exercise that path. Codes and mobiles are unique per run, which keeps files independent.
 * Call `cleanup()` in `afterAll`.
 */
export function createFixtures() {
  const seed = rawSeed();
  const authAdmin = createAuthClient({ url: URLS.supabaseUrl, secretKey: URLS.secretKey }).admin;
  const platform = createPlatform({ auth: authAdmin, requestId: "fixtures" });
  const run = Math.floor(Math.random() * 1e6).toString(36);
  let n = 0;
  const authIds: string[] = [];

  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: GEN-FN-1 — test fixture builder; linear setup steps
  async function seedClinic<K extends string>(opts: {
    subscription?: SubscriptionStatus;
    suspended?: boolean;
    timezone?: string;
    users: Record<K, UserSpec>;
  }): Promise<FixtureClinic<K>> {
    const code = `f${run}-${++n}`;
    const { id } = await platform.createClinic({
      code,
      name: `Fixture ${code}`,
      ...(opts.timezone ? { timezone: opts.timezone } : {}),
    });
    seed.track("clinic", id);
    if ((opts.subscription ?? "active") === "active") {
      await platform.setSubscription({ clinicCode: code, status: "active", force: true });
    }

    const users = {} as Record<K, FixtureUser>;
    for (const [key, spec] of Object.entries<UserSpec>(opts.users)) {
      const mobile = seed.nextMobile();
      const created = await platform.createUser({
        clinicCode: code,
        fullName: `User ${key}`,
        mobile,
        roles: spec.roles,
        ...(spec.mustChange ? {} : { initialPassword: FIXTURE_PASSWORD }),
      });
      authIds.push(created.userId);
      seed.track("user", created.userId);
      const password = spec.mustChange ? created.tempPassword : FIXTURE_PASSWORD;
      const token = await gotrue.signIn(mobile, password);
      const rows = await seed.admin<{ id: string }[]>`
        select id from app.clinic_memberships where clinic_id = ${id} and user_id = ${created.userId}`;
      users[key as K] = {
        id: created.userId,
        mobile,
        roles: spec.roles,
        password,
        token,
        membershipIds: rows.map((r) => r.id),
      };
      if (spec.status === "deactivated") {
        await platform.deactivateUser({ mobile });
      }
    }

    if (opts.suspended) {
      await platform.suspend({ clinicCode: code, reason: "fixture" });
    }
    return { id, code, users };
  }

  return {
    seedClinic,
    platform,
    /** Superuser connection for assertions that must see every clinic's rows. */
    admin: seed.admin,
    async cleanup() {
      await seed.cleanup();
      await Promise.all(authIds.map((id) => authAdmin.deleteUser(id).catch(() => undefined)));
    },
  };
}
