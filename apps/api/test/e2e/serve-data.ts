import { closeDb, initDb } from "../../src/db/client";
import { URLS } from "../integration/env";
import { removeFilesOf } from "../integration/helpers/document-kit";
import { createFixtures } from "../integration/helpers/fixtures";
import { seedWorkingWeek } from "../integration/helpers/working-week";

/**
 * Data for the browser tests (`apps/web/e2e`), which start this as a process: the web may not
 * import API code. It builds the clinics, prints them as one line of JSON, and removes everything
 * when its stdin closes, so also when the tests are stopped half-way. Local stack only.
 */
/** A timezone where it is between 12 and 1 pm now: today has free slots whenever the tests run. */
function noonTimezone(): string {
  const offset = 12 - new Date().getUTCHours();
  // The sign of these names is reversed: `Etc/GMT-5` is five hours ahead of UTC.
  return offset > 0 ? `Etc/GMT-${offset}` : `Etc/GMT+${-offset}`;
}

initDb(URLS.api, { max: 2 });
const fx = createFixtures();
let clinicWithFiles: string | undefined;
try {
  const clinic = await fx.seedClinic({
    users: {
      reception: { roles: ["receptionist"] },
      doctor: { roles: ["doctor"] },
      doctor2: { roles: ["doctor"] },
      newcomer: { roles: ["doctor"], mustChange: true },
    },
  });
  // `visit-notes.spec.ts` runs beside the walk-in day, so it has a clinic of its own.
  const notes = await fx.seedClinic({
    users: { reception: { roles: ["receptionist"] }, doctor: { roles: ["doctor"] } },
  });
  // For `appointments.spec.ts`.
  const booked = await fx.seedClinic({
    timezone: noonTimezone(),
    users: {
      owner: { roles: ["owner"] },
      reception: { roles: ["receptionist"] },
      doctor: { roles: ["doctor"] },
    },
  });
  await seedWorkingWeek(
    fx.admin,
    { id: booked.id, ownerId: booked.users.owner.id, doctorIds: booked.users.doctor.membershipIds },
    { from: "08:00", to: "20:00" },
  );
  // For `follow-up-documents.spec.ts`.
  const returning = await fx.seedClinic({
    timezone: noonTimezone(),
    users: {
      owner: { roles: ["owner"] },
      reception: { roles: ["receptionist"] },
      doctor: { roles: ["doctor"] },
    },
  });
  clinicWithFiles = returning.id;
  await seedWorkingWeek(
    fx.admin,
    {
      id: returning.id,
      ownerId: returning.users.owner.id,
      doctorIds: returning.users.doctor.membershipIds,
    },
    { from: "08:00", to: "20:00" },
  );
  const inactive = await fx.seedClinic({
    subscription: "inactive",
    users: { reception: { roles: ["receptionist"] } },
  });
  const login = ({ mobile, password }: { mobile: string; password: string }) => ({
    mobile,
    password,
  });
  const data = {
    reception: login(clinic.users.reception),
    doctor: login(clinic.users.doctor),
    newcomer: login(clinic.users.newcomer),
    notesReception: login(notes.users.reception),
    notesDoctor: login(notes.users.doctor),
    bookedOwner: login(booked.users.owner),
    bookedReception: login(booked.users.reception),
    bookedDoctor: login(booked.users.doctor),
    returningReception: login(returning.users.reception),
    returningDoctor: login(returning.users.doctor),
    inactive: login(inactive.users.reception),
  };
  process.stdout.write(`${JSON.stringify(data)}\n`);
  await new Promise<void>((resolve) => {
    process.stdin.on("end", resolve).on("close", resolve).resume();
  });
} finally {
  if (clinicWithFiles) {
    await removeFilesOf(clinicWithFiles);
  }
  await fx.cleanup();
  await closeDb();
}
