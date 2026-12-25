import type { Appointment, ArriveAppointmentRequest } from "@oneswasth/shared";
import { type ClinicCtx, withClinicTx } from "../../db/with-clinic-tx";
import { foundOr404 } from "../../lib/rows";
import { clinicDateOf } from "../clinic";
import { createVisit } from "../queue";
import * as repo from "./appointments.repo";
import { loadAppointment } from "./appointments.view";

/**
 * Confirm arrival: the appointment becomes Arrived and gets a Registered visit, in no queue
 * (PROJECT_SUMMARY §4.3). It is the queue's "new visit" with an appointment, so both follow the
 * same rules: that step takes the locks and checks the version. `created` is false for a retry.
 */
export async function confirmArrival(
  ctx: ClinicCtx,
  id: string,
  body: ArriveAppointmentRequest,
): Promise<{ appointment: Appointment; created: boolean }> {
  const { clinicId } = ctx;
  const { patientId, doctorId } = await withClinicTx(ctx, async (tx) =>
    foundOr404(await repo.selectAppointment(tx, clinicId, id)),
  );
  const { created } = await createVisit(ctx, {
    id: body.visitId,
    patientId,
    doctorId,
    addToQueue: false,
    appointment: { id, expectedVersion: body.expectedVersion },
    ...(body.resolveEarlier ? { resolveEarlier: body.resolveEarlier } : {}),
  });
  const appointment = await withClinicTx(ctx, async (tx) =>
    loadAppointment(tx, clinicId, id, await clinicDateOf(tx, clinicId)),
  );
  return { appointment, created };
}
