import { newId, type Role, type SubscriptionStatus } from "@oneswasth/shared";
import { loadCliEnv } from "../src/config/env";
import { closeDb, initDb } from "../src/db/client";
import { createAuthClient } from "../src/lib/supabase-auth";
import { createPlatform, PlatformError } from "../src/modules/platform";
import { assertLocal } from "./lib/local-db";

/**
 * `pnpm db:seed`: demo data for local development, built through the same platform services as
 * the CLI. Idempotent (existing users are skipped) and refuses any non-local target.
 * The dev password is public on purpose; it is listed in apps/api/.env.example.
 */
const env = loadCliEnv();
assertLocal(env.SUPABASE_URL);
assertLocal(env.DATABASE_URL_API);

const DEV_PASSWORD = "Demo1234pass";
const clinics: {
  code: string;
  name: string;
  subscription: SubscriptionStatus;
  users: { name: string; mobile: string; roles: Role[] }[];
}[] = [
  {
    code: "demo",
    name: "Demo Clinic",
    subscription: "active",
    users: [
      { name: "Riya Receptionist", mobile: "+919000000001", roles: ["receptionist"] },
      { name: "Dev Doctor", mobile: "+919000000002", roles: ["doctor"] },
      { name: "Asha Owner-Doctor", mobile: "+919000000003", roles: ["owner", "doctor"] },
    ],
  },
  {
    code: "demo-inactive",
    name: "Demo Inactive Clinic",
    subscription: "inactive",
    users: [{ name: "Ira Inactive", mobile: "+919000000004", roles: ["receptionist"] }],
  },
];

initDb(env.DATABASE_URL_API, { max: 2 });
const auth = createAuthClient({ url: env.SUPABASE_URL, secretKey: env.SUPABASE_SECRET_KEY });
const platform = createPlatform({ auth: auth.admin, requestId: `seed-${newId()}` });

try {
  for (const c of clinics) {
    try {
      await platform.showClinic({ clinicCode: c.code });
    } catch (e) {
      if (!(e instanceof PlatformError && e.kind === "not_found")) {
        throw e;
      }
      await platform.createClinic({ code: c.code, name: c.name });
    }
    await platform.setSubscription({ clinicCode: c.code, status: c.subscription, force: true });
    for (const u of c.users) {
      try {
        await platform.createUser({
          clinicCode: c.code,
          fullName: u.name,
          mobile: u.mobile,
          roles: u.roles,
          initialPassword: DEV_PASSWORD,
        });
        console.log(`created ${c.code}: ${u.mobile}  ${u.roles.join("+")}`);
      } catch (e) {
        if (!(e instanceof PlatformError && e.reason === "mobile_registered")) {
          throw e;
        }
        console.log(`exists  ${c.code}: ${u.mobile}`);
      }
    }
  }
  console.log(`\nAll demo users sign in with password: ${DEV_PASSWORD}`);
} finally {
  await closeDb();
}
