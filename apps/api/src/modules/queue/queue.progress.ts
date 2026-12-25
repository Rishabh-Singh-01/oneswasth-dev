import {
  type CancelVisitRequest,
  type CompleteVisitRequest,
  canTransitionVisit,
  newId,
  type QueueVisit,
  type StartConsultingRequest,
  type VisitStatus,
} from "@oneswasth/shared";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { actorOf, assertVersion } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { clinicDateOf } from "../clinic";
import { assertOwnVisit, assertToday } from "./queue.access";
import { loadVisit } from "./queue.board";
import { lockVisit, withQueueTx } from "./queue.locks";
import * as repo from "./queue.repo";
import { sendSignal } from "./queue.signal";
import { fieldsFor, recordStatusEvents } from "./queue.status";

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

    const at = new Date();
    const startEventId = newId();
    if (current) {
      await repo.updateVisit(tx, current, actorOf(ctx), fieldsFor(current, "completed", at));
    }
    await repo.updateVisit(tx, visit, actorOf(ctx), {
      ...fieldsFor(visit, "consulting", at),
      replacedVisitId: current?.id ?? null,
    });
    await recordStatusEvents(tx, ctx, [
      { visit, to: "consulting", id: startEventId },
      ...(current
        ? [
            {
              visit: current,
              to: "completed" as const,
              isAuto: true,
              causeEventId: startEventId,
            },
          ]
        : []),
    ]);
    if (current) {
      await recordAudit(tx, ctx, {
        action: "visit.completed",
        entityType: "visit",
        entityId: current.id,
        before: { status: "consulting" },
        after: { status: "completed", replacedByVisitId: visit.id },
      });
    }
    await recordAudit(tx, ctx, {
      action: "visit.consulting_started",
      entityType: "visit",
      entityId: visit.id,
      before: { status: visit.status },
      after: { status: "consulting" },
    });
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
    await repo.updateVisit(tx, visit, actorOf(ctx), {
      ...fieldsFor(visit, step.to, new Date()),
      ...(step.cancelReason ? { cancelReason: step.cancelReason } : {}),
    });
    await recordStatusEvents(tx, ctx, [{ visit, to: step.to }]);
    await recordAudit(tx, ctx, {
      action: `visit.${step.to}`,
      entityType: "visit",
      entityId: visitId,
      before: { status: visit.status },
      after: { status: step.to },
    });
    await sendSignal(tx, "visit", visitId, visit.doctorId);
    return loadVisit(tx, clinicId, visitId, today);
  });
}

export const completeVisit = (ctx: ClinicCtx, visitId: string, body: CompleteVisitRequest) =>
  endVisit(ctx, visitId, { to: "completed", ...body });

export const cancelVisit = (ctx: ClinicCtx, visitId: string, body: CancelVisitRequest) =>
  endVisit(ctx, visitId, {
    to: "cancelled",
    expectedVersion: body.expectedVersion,
    ...(body.reason ? { cancelReason: body.reason } : {}),
  });
