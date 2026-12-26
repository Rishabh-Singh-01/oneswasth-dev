import type { Appointment } from "@oneswasth/shared";
import type { Tx } from "../../db/with-clinic-tx";
import { foundOr404 } from "../../lib/rows";
import { toAppointment } from "./appointments.mapper";
import * as repo from "./appointments.repo";

/** Rows as the API shows them, each with its visit. */
export async function withVisits(
  tx: Tx,
  clinicId: string,
  rows: readonly repo.AppointmentView[],
  today: string,
): Promise<Appointment[]> {
  const ids = rows.filter((a) => a.arrivedAt !== null).map((a) => a.id);
  const visits = ids.length > 0 ? await repo.selectVisitsOf(tx, clinicId, ids) : [];
  const byAppointment = new Map(visits.map((v) => [v.appointmentId, v]));
  return rows.map((a) => toAppointment(a, byAppointment.get(a.id), today));
}

/** An appointment as the screens show it, read back after a command. 404 for a foreign id. */
export async function loadAppointment(
  tx: Tx,
  clinicId: string,
  id: string,
  today: string,
): Promise<Appointment> {
  const row = foundOr404(await repo.selectAppointmentView(tx, clinicId, id));
  return foundOr404((await withVisits(tx, clinicId, [row], today))[0]);
}
