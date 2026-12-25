import {
  blocksAssignment,
  type DoctorAvailability,
  type DoctorAvailabilityListResponse,
  type SetAvailabilityRequest,
} from "@oneswasth/shared";
import { sendSignal } from "../../db/live-signal";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { actorOf } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { lockDoctorCalendar, refreshFlags } from "../calendar";
import { clinicDateOf } from "../clinic";
import { assertOwnVisit } from "./queue.access";
import { selectDoctor, selectDoctors, upsertAvailability } from "./queue.doctors.repo";
import { ensureQueueDay, lockActiveDoctor, lockQueueDays, withQueueTx } from "./queue.locks";
import { toAvailability } from "./queue.mapper";

const loadAvailability = async (tx: Tx, clinicId: string, today: string, doctorId: string) =>
  toAvailability(foundOr404(await selectDoctor(tx, clinicId, today, doctorId)));

export function listAvailability(ctx: ClinicCtx): Promise<DoctorAvailabilityListResponse> {
  return withClinicTx(ctx, async (tx) => {
    const today = await clinicDateOf(tx, ctx.clinicId);
    const doctors = await selectDoctors(tx, ctx.clinicId, today);
    return { items: doctors.filter((d) => d.isActive).map(toAvailability) };
  });
}

/**
 * Locks the doctor's calendar and their queue of today, so nobody is booked or added while the
 * status changes. Only Absent matters to appointments: the others end in time for a later slot.
 */
export function setAvailability(
  ctx: ClinicCtx,
  doctorId: string,
  body: SetAvailabilityRequest,
): Promise<DoctorAvailability> {
  return withQueueTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const today = await clinicDateOf(tx, clinicId);
    await loadAvailability(tx, clinicId, today, doctorId); // 404 before 403
    await assertOwnVisit(tx, ctx, doctorId);
    await lockDoctorCalendar(tx, clinicId, doctorId);
    await lockQueueDays(tx, clinicId, [await ensureQueueDay(tx, clinicId, doctorId, today)]);
    await lockActiveDoctor(tx, clinicId, doctorId);
    const before = await loadAvailability(tx, clinicId, today, doctorId);
    if (before.status === body.status) {
      return before;
    }
    if (before.status !== body.expectedStatus) {
      throw new AppError("stale_version");
    }
    await upsertAvailability(tx, {
      doctorId,
      clinicId,
      status: body.status,
      clinicDate: today,
      updatedBy: actorOf(ctx),
      updatedAt: new Date(),
    });
    await recordAudit(tx, ctx, {
      action: "doctor.availability_changed",
      entityType: "doctor",
      entityId: doctorId,
      before: { status: before.status },
      after: { status: body.status },
    });
    if (before.status === "absent" || body.status === "absent") {
      await refreshFlags(tx, ctx, { today, doctorId, onlyToday: true });
    }
    await sendSignal(tx, "availability", doctorId, doctorId);
    return loadAvailability(tx, clinicId, today, doctorId);
  });
}

/** The doctor can be given a new patient right now. Call with their queue day locked. */
export async function assertAssignable(
  tx: Tx,
  clinicId: string,
  doctorId: string,
  today: string,
): Promise<void> {
  await lockActiveDoctor(tx, clinicId, doctorId);
  const { status } = await loadAvailability(tx, clinicId, today, doctorId);
  if (blocksAssignment(status)) {
    throw new AppError("doctor_unavailable");
  }
}
