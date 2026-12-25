import {
  type CancelVisitRequest,
  type CompleteVisitRequest,
  canTransitionVisit,
  newId,
  type QueueVisit,
  type StartConsultingRequest,
  type VisitStatus,
} from "@oneswasth/shared";
import { sendSignal } from "../../db/live-signal";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { assertVersion } from "../../lib/service-utils";
import { clinicDateOf } from "../clinic";
import { assertOwnVisit, assertToday } from "./queue.access";
import { loadVisit } from "./queue.board";
import { lockVisit, withQueueTx } from "./queue.locks";
import * as repo from "./queue.repo";
import { applyStatus } from "./queue.status";

/** Locks a visit for a normal step to `to`: the caller's own, unchanged, and in a fitting status. */
async function lockForStep(
  tx: Tx,
  ctx: ClinicCtx,
  visitId: string,
  step: { to: VisitStatus; expectedVersion: number },
): Promise<repo.VisitRow> {
  const visit = await lockVisit(tx, ctx.clinicId, visitId);
  await assertOwnVisit(tx, ctx, visit.doctorId);
  assertVersion(visit.version, step.expectedVersion);
  if (!canTransitionVisit(visit.status, step.to)) {
    throw new AppError("invalid_transition", { detail: `The visit is ${visit.status}` });
  }
  return visit;
}

/**
 * Starts a consultation and completes the doctor's current one. Reception and the doctor may both
 * press "next": the second call names a visit that is no longer in consultation and is refused.
 */
export function startConsulting(
  ctx: ClinicCtx,
  visitId: string,
  body: StartConsultingRequest,
): Promise<QueueVisit> {
  return withQueueTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const today = await clinicDateOf(tx, clinicId);
    const { expectedVersion } = body;
    const visit = await lockForStep(tx, ctx, visitId, { to: "consulting", expectedVersion });
    assertToday(visit, today);
    const current = visit.queueDayId
      ? await repo.selectConsulting(tx, clinicId, visit.queueDayId)
      : undefined;
    if ((current?.id ?? null) !== body.expectedConsultingVisitId) {
      throw new AppError("stale_version", { detail: "Another visit is in consultation now" });
    }

    const startEventId = newId();
    const start = {
      visit,
      to: "consulting",
      set: { replacedVisitId: current?.id ?? null },
      event: { id: startEventId },
      action: "visit.consulting_started",
    } as const;
    if (current) {
      const end = {
        visit: current,
        to: "completed",
        event: { isAuto: true, causeEventId: startEventId },
        action: "visit.completed",
        after: { replacedByVisitId: visit.id },
      } as const;
      await applyStatus(tx, ctx, end, start);
    } else {
      await applyStatus(tx, ctx, start);
    }
    await sendSignal(tx, "visit", visit.id, visit.doctorId);
    return loadVisit(tx, clinicId, visitId, today);
  });
}

/** Completing or cancelling: also possible for a visit left open on an earlier day. */
function endVisit(
  ctx: ClinicCtx,
  visitId: string,
  step: { to: "completed" | "cancelled"; expectedVersion: number; cancelReason?: string },
): Promise<QueueVisit> {
  return withQueueTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const today = await clinicDateOf(tx, clinicId);
    const visit = await lockForStep(tx, ctx, visitId, step);
    await applyStatus(tx, ctx, {
      visit,
      to: step.to,
      set: step.cancelReason ? { cancelReason: step.cancelReason } : {},
      action: `visit.${step.to}`,
    });
    await sendSignal(tx, "visit", visitId, visit.doctorId);
    return loadVisit(tx, clinicId, visitId, today);
  });
}

/**
 * Cancels the visit of an arrival that is undone or cancelled with its appointment. The patient is
 * in no queue yet. Call with the visit locked.
 */
export async function cancelArrival(tx: Tx, ctx: ClinicCtx, visit: repo.VisitRow): Promise<void> {
  await applyStatus(tx, ctx, { visit, to: "cancelled", action: "visit.cancelled" });
  await sendSignal(tx, "visit", visit.id, visit.doctorId);
}

export const completeVisit = (ctx: ClinicCtx, visitId: string, body: CompleteVisitRequest) =>
  endVisit(ctx, visitId, { to: "completed", ...body });

export const cancelVisit = (ctx: ClinicCtx, visitId: string, body: CancelVisitRequest) =>
  endVisit(ctx, visitId, {
    to: "cancelled",
    expectedVersion: body.expectedVersion,
    ...(body.reason ? { cancelReason: body.reason } : {}),
  });
