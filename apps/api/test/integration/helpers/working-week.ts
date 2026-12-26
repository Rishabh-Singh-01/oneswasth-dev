import { newId } from "@oneswasth/shared";
import type { rawSeed } from "./raw-seed";

/** Opens a clinic, with these doctors working the same hours, on every day of the week. */
export async function seedWorkingWeek(
  admin: ReturnType<typeof rawSeed>["admin"],
  clinic: { id: string; ownerId: string; doctorIds: readonly string[] },
  hours: { from: string; to: string },
): Promise<void> {
  const { id, ownerId, doctorIds } = clinic;
  for (const weekday of [1, 2, 3, 4, 5, 6, 7]) {
    await admin`insert into app.clinic_hours (id, clinic_id, weekday, opens_at, closes_at, created_by)
      values (${newId()}, ${id}, ${weekday}, ${hours.from}, ${hours.to}, ${ownerId})`;
    for (const doctorId of doctorIds) {
      await admin`insert into app.doctor_schedule_blocks (id, clinic_id, doctor_id, weekday, starts_at, ends_at, created_by)
        values (${newId()}, ${id}, ${doctorId}, ${weekday}, ${hours.from}, ${hours.to}, ${ownerId})`;
    }
  }
  await admin`update app.doctor_profiles set slot_minutes = 15 where clinic_id = ${id}`;
}
