import { newId, type Role, type SubscriptionStatus } from "@oneswasth/shared";
import { loadCliEnv } from "../src/config/env";
import { closeDb, initDb } from "../src/db/client";
import type { ClinicCtx } from "../src/db/with-clinic-tx";
import { createAuthClient } from "../src/lib/supabase-auth";
import { createStorageClient } from "../src/lib/supabase-storage";
import { findDuplicates, getPatientCount, registerPatient } from "../src/modules/patients";
import { createPlatform, PlatformError } from "../src/modules/platform";
import { completeVisit, createVisit, getBoard, startConsulting } from "../src/modules/queue";
import { addNote } from "../src/modules/visits";
import { findPatients, seedAppointments } from "./lib/demo-appointments";
import { demoPatients } from "./lib/demo-patients";
import { seedDocuments, seedFollowUps } from "./lib/demo-records";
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

/** Someone of the demo clinic: the receptionist does most of what follows, doctors write notes. */
async function demoMember(
  role: "receptionist" | "doctor" | "owner",
  fullName?: string,
): Promise<ClinicCtx> {
  const { clinic, members } = await platform.showClinic({ clinicCode: "demo" });
  const userId = members.find(
    (m) => m.roles.some((r) => r.role === role) && (!fullName || m.fullName === fullName),
  )?.userId;
  if (!userId) {
    throw new Error(`the demo clinic has no ${role} ${fullName ?? ""}`);
  }
  return { clinicId: clinic.id, userId, roles: [role], actorKind: "user", requestId: "seed" };
}

/** Demo patients in the active clinic. Skipped if any exist. */
async function seedPatients(ctx: ClinicCtx) {
  if ((await getPatientCount(ctx)).count > 0) {
    console.log("exists  demo: patients");
    return;
  }
  for (const p of demoPatients) {
    const { items } = await findDuplicates(ctx, p);
    const acknowledgedDuplicateIds = items.map((m) => m.id);
    await registerPatient(ctx, { id: newId(), ...p, acknowledgedDuplicateIds });
  }
  console.log(`created demo: ${demoPatients.length} patients`);
}

const REASONS = ["Fever and cough", "Follow-up", "Back pain", undefined, "Blood pressure check"];

/** Each doctor has seen their first patient (with a note and an amendment) and is with the second. */
async function seedConsultations(ctx: ClinicCtx) {
  const { doctors } = await getBoard(ctx);
  for (const { fullName, waiting } of doctors) {
    const [first, second] = waiting;
    // Doctors are found by name: of two with the same one, nobody knows whose visit it is.
    const isNamesake = doctors.filter((d) => d.fullName === fullName).length > 1;
    if (!first || !second || isNamesake) {
      continue;
    }
    const start = (visit: typeof first) =>
      startConsulting(ctx, visit.id, {
        expectedVersion: visit.version,
        expectedConsultingVisitId: null,
      });
    const doctor = await demoMember("doctor", fullName);
    const { version } = await start(first);
    await addNote(doctor, first.id, {
      id: newId(),
      body: "Viral fever, day three. Throat red, chest clear.\n\nRest, fluids, paracetamol if needed.",
    });
    await completeVisit(ctx, first.id, { expectedVersion: version });
    await addNote(doctor, first.id, {
      id: newId(),
      body: "Advised a blood count if the fever lasts beyond Monday.",
    });
    await start(second);
  }
}

/** A half-run day: visits seen and in progress, a few waiting, one just arrived. Skipped once today has visits. */
async function seedToday(ctx: ClinicCtx) {
  const { doctors, arrived, finished, earlier } = await getBoard(ctx);
  if (arrived.length + finished.length > 0 || doctors.some((d) => d.consulting || d.waiting[0])) {
    console.log("exists  demo: visits today");
    return;
  }
  const people = demoPatients.slice(0, 4 * doctors.length + 1);
  for (const [i, person] of people.entries()) {
    const { items } = await findDuplicates(ctx, person);
    const patientId = items.find((m) => m.fullName === person.fullName)?.id;
    if (!patientId) {
      continue; // renamed by hand since the first seed
    }
    const old = earlier.find((v) => v.patient.id === patientId);
    const isLast = i === people.length - 1;
    const doctorId = doctors[i % doctors.length]?.doctorId;
    const reason = REASONS[i % REASONS.length];
    await createVisit(ctx, {
      id: newId(),
      patientId,
      addToQueue: !isLast,
      ...(isLast ? {} : { doctorId }),
      ...(reason ? { reason } : {}),
      ...(old
        ? { resolveEarlier: { visitId: old.id, expectedVersion: old.version, to: "cancelled" } }
        : {}),
    });
  }
  await seedConsultations(ctx);
  console.log(`created demo: ${people.length} visits today`);
}

/** Follow-ups and documents for today's walk-ins. */
async function seedRecords(ctx: ClinicCtx) {
  const patientIds = await findPatients(ctx, demoPatients.slice(0, 8));
  await seedFollowUps(ctx, patientIds);
  const { SUPABASE_PUBLISHABLE_KEY: publishableKey } = process.env;
  const password = env.SUPABASE_STORAGE_PASSWORD;
  if (!password || !publishableKey) {
    console.log("skipped demo: documents (SUPABASE_STORAGE_PASSWORD is not set)");
    return;
  }
  const api = { url: env.SUPABASE_URL, publishableKey };
  const storage = createStorageClient({ ...api, password, auth: createAuthClient(api) });
  await seedDocuments(ctx, storage, patientIds);
}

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
  const reception = await demoMember("receptionist");
  await seedPatients(reception);
  await seedToday(reception);
  await seedAppointments(reception, await demoMember("owner"));
  await seedRecords(reception);
  console.log(`\nAll demo users sign in with password: ${DEV_PASSWORD}`);
} finally {
  await closeDb();
}
