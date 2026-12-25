import { type Appointment, type DoctorQueue, newId } from "@oneswasth/shared";
import type { ClinicCtx } from "../../src/db/with-clinic-tx";
import {
  bookAppointment,
  confirmArrival,
  getAppointmentDay,
  getSlots,
} from "../../src/modules/appointments";
import { getHours, updateHours } from "../../src/modules/clinic";
import { findDuplicates } from "../../src/modules/patients";
import { getBoard } from "../../src/modules/queue";
import { addDoctorException, getDoctor, updateDoctorSchedule } from "../../src/modules/staff";
import { demoPatients } from "./demo-patients";

const WEEK = [1, 2, 3, 4, 5, 6, 7];
const REASONS = ["Skin rash", undefined, "Diabetes review", "Knee pain"];

const daysAfter = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Long hours on every day, so a demo has free slots whenever it is given. Own hours are kept. */
async function seedHours(owner: ClinicCtx, doctors: readonly DoctorQueue[]) {
  const { weekly, hoursVersion } = await getHours(owner);
  if (weekly.length === 0) {
    await updateHours(owner, {
      expectedVersion: hoursVersion,
      weekly: WEEK.map((weekday) => ({ weekday, opensAt: "08:00", closesAt: "22:00" })),
    });
  }
  for (const { doctorId } of doctors) {
    const { blocks, version } = await getDoctor(owner, doctorId);
    if (blocks.length === 0) {
      await updateDoctorSchedule(owner, doctorId, {
        expectedVersion: version,
        blocks: WEEK.map((weekday) => ({ weekday, startsAt: "09:00", endsAt: "21:00" })),
      });
    }
  }
}

type Day = { doctorId: string; date: string; slots: string[] };

/** The first day from `from` on, within a week, on which one of the doctors has free slots. */
async function findDay(
  ctx: ClinicCtx,
  doctors: readonly DoctorQueue[],
  from: string,
  days = 7,
): Promise<Day | undefined> {
  for (let i = 0; i < days; i++) {
    const date = daysAfter(from, i);
    for (const { doctorId } of doctors) {
      const { slots } = await getSlots(ctx, doctorId, date);
      if (slots.length > 0) {
        return { doctorId, date, slots };
      }
    }
  }
  return undefined;
}

/** Books every fourth free slot of a day for these patients. */
async function bookDay(ctx: ClinicCtx, day: Day | undefined, patientIds: readonly string[]) {
  const booked: Appointment[] = [];
  for (const [i, patientId] of patientIds.entries()) {
    const startsAt = day?.slots[i * 4];
    const reason = REASONS[i % REASONS.length];
    if (day && startsAt) {
      const { appointment } = await bookAppointment(ctx, {
        id: newId(),
        patientId,
        doctorId: day.doctorId,
        startsAt,
        ...(reason ? { reason } : {}),
      });
      booked.push(appointment);
    }
  }
  return booked;
}

/** From the end of the list: the ones at the start are today's walk-ins. */
async function findPatients(ctx: ClinicCtx): Promise<string[]> {
  const ids: string[] = [];
  for (const person of demoPatients.slice(-8)) {
    const { items } = await findDuplicates(ctx, person);
    const match = items.find((m) => m.fullName === person.fullName);
    ids.push(...(match ? [match.id] : []));
  }
  return ids;
}

/**
 * Appointments for today if a doctor still has time (one has arrived), for the next working day,
 * and one on a day its doctor went on leave afterwards, which is flagged. Skipped while there are
 * appointments today or some that need attention.
 */
export async function seedAppointments(reception: ClinicCtx, owner: ClinicCtx): Promise<void> {
  const { doctors, clinicDate } = await getBoard(reception);
  await seedHours(owner, doctors);
  const { items, attentionCount } = await getAppointmentDay(reception, {});
  if (items.length + attentionCount > 0) {
    console.log("exists  demo: appointments");
    return;
  }
  const patients = await findPatients(reception);
  const todayOnly = await findDay(reception, doctors, clinicDate, 1);
  const [arriving] = await bookDay(reception, todayOnly, patients.slice(0, 4));
  if (arriving) {
    const body = { expectedVersion: arriving.version, visitId: newId() };
    await confirmArrival(reception, arriving.id, body);
  }
  const next = await findDay(reception, doctors, daysAfter(clinicDate, 1));
  await bookDay(reception, next, patients.slice(4, 7));
  const later = await findDay(reception, doctors, daysAfter(next?.date ?? clinicDate, 1));
  if (later) {
    await bookDay(reception, later, patients.slice(7));
    const { doctorId, date } = later;
    await addDoctorException(owner, doctorId, { id: newId(), date, kind: "unavailable" });
  }
  console.log("created demo: appointments");
}
