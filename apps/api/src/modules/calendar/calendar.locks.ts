import type { Tx } from "../../db/with-clinic-tx";
import { foundOr404 } from "../../lib/rows";
import * as repo from "./calendar.repo";

/**
 * One lock order for everything that touches the day (BE-TX-3): clinic, doctor profiles,
 * `visit_counters`, queue days in id order, visits, the doctor's membership, appointments in id
 * order, follow-ups in id order (`follow-up-links`). Owner changes lock the clinic row `FOR UPDATE` (`lockClinicForSetup`).
 */

/**
 * First lock of every booking: it takes turns with the owner's changes, so none slips past a flag
 * refresh, and with every other booking of the doctor. New visits are not held up. 404 for an id
 * that is not a doctor of this clinic.
 */
export async function lockForBooking(tx: Tx, clinicId: string, doctorId: string): Promise<void> {
  await repo.lockClinicShared(tx, clinicId);
  foundOr404(await repo.lockDoctorProfile(tx, clinicId, doctorId));
}

/**
 * First lock of every queue command. Every insert takes this lock on the clinic anyway (foreign
 * key); taken last, it could wait for an owner's change that waits for this command's own locks.
 */
export async function lockClinicForQueue(tx: Tx, clinicId: string): Promise<void> {
  await repo.lockClinicKey(tx, clinicId);
}

/** Before the doctor's queue day, when their availability changes: no booking gets in between. */
export async function lockDoctorCalendar(tx: Tx, clinicId: string, doctorId: string) {
  foundOr404(await repo.lockDoctorProfile(tx, clinicId, doctorId));
}

/** The last lock of a command. 404 for an appointment this clinic does not have. */
export const lockAppointment = async (tx: Tx, clinicId: string, appointmentId: string) =>
  foundOr404(await repo.lockAppointmentRow(tx, clinicId, appointmentId));
