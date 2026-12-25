import type { Tx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { assertVersion } from "../../lib/service-utils";
import { lockAppointment } from "./calendar.locks";
import type { AppointmentRow } from "./calendar.repo";

type Arrival = {
  appointment: { id: string; expectedVersion: number };
  patientId: string;
  today: string;
};

/** The locked appointment a patient came for: their own, of today, and not arrived yet. */
export async function lockForArrival(
  tx: Tx,
  clinicId: string,
  { appointment: wanted, patientId, today }: Arrival,
): Promise<AppointmentRow> {
  const appointment = await lockAppointment(tx, clinicId, wanted.id);
  if (appointment.patientId !== patientId) {
    throw new AppError("validation_failed", { detail: "The appointment is of another patient" });
  }
  assertVersion(appointment.version, wanted.expectedVersion);
  if (appointment.status !== "scheduled") {
    throw new AppError("invalid_transition", {
      detail: `The appointment is ${appointment.status}`,
    });
  }
  if (appointment.clinicDate !== today) {
    throw new AppError("invalid_transition", { detail: "The appointment is not today" });
  }
  return appointment;
}
