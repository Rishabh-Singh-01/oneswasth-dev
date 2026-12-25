import { closeDb, initDb } from "../../src/db/client";
import { URLS } from "../integration/env";
import { createFixtures } from "../integration/helpers/fixtures";

/**
 * Data for the browser tests (`apps/web/e2e`), which start this as a process: the web may not
 * import API code. It builds the clinics, prints them as one line of JSON, and removes everything
 * when its stdin closes, so also when the tests are stopped half-way. Local stack only.
 */
initDb(URLS.api, { max: 2 });
const fx = createFixtures();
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
    inactive: login(inactive.users.reception),
  };
  process.stdout.write(`${JSON.stringify(data)}\n`);
  await new Promise<void>((resolve) => {
    process.stdin.on("end", resolve).on("close", resolve).resume();
  });
} finally {
  await fx.cleanup();
  await closeDb();
}
