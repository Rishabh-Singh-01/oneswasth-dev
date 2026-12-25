import {
  type CorrectVisitRequest,
  correctionsOf,
  OPEN_VISIT_STATUSES,
  type QueueVisit,
  type VisitStatus,
} from "@oneswasth/shared";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { actorOf, assertVersion } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { clinicDateOf } from "../clinic";
import { loadVisit } from "./queue.board";
import { selectLatestStatusEvent } from "./queue.events.repo";
import { lockCounter, lockVisit, withQueueTx } from "./queue.locks";
import { firstPosition, lastPosition } from "./queue.order";
import * as repo from "./queue.repo";
import { sendSignal } from "./queue.signal";
import { fieldsFor, recordStatusEvents } from "./queue.status";

/** Going back to an open status must not give the patient a second open visit. */
async function assertNoOtherOpenVisit(tx: Tx, visit: repo.VisitRow, to: VisitStatus) {
  if (!OPEN_VISIT_STATUSES.includes(to)) {
    return;
  }
  const { clinicId, patientId, id } = visit;
  if ((await repo.selectOpenVisitsOfPatient(tx, clinicId, patientId, id)).length > 0) {
    throw new AppError("duplicate_active_visit");
  }
}

/** The place in the queue after a correction: back in front from the room, at the end otherwise. */
function positionAfter(tx: Tx, visit: repo.VisitRow, to: VisitStatus): Promise<number> | null {
  if (to !== "waiting" || !visit.queueDayId) {
    return null;
  }
  return visit.status === "consulting"
    ? firstPosition(tx, visit.clinicId, visit.queueDayId)
    : lastPosition(tx, visit.clinicId, visit.queueDayId);
}

/** Applies one correction. The event it undoes stays in the history and is linked. */
async function applyCorrection(tx: Tx, ctx: ClinicCtx, visit: repo.VisitRow, to: VisitStatus) {
  await assertNoOtherOpenVisit(tx, visit, to);
  if (to === "consulting" && visit.queueDayId) {
    if (await repo.selectConsulting(tx, visit.clinicId, visit.queueDayId)) {
      throw new AppError("invalid_transition", { detail: "The doctor is with another patient" });
    }
  }
  const latest = foundOr404(await selectLatestStatusEvent(tx, visit.clinicId, visit.id));
  await repo.updateVisit(tx, visit, actorOf(ctx), {
    ...fieldsFor(visit, to, new Date()),
    position: await positionAfter(tx, visit, to),
  });
  await recordStatusEvents(tx, ctx, [{ visit, to, corrects: latest.id }]);
  await recordAudit(tx, ctx, {
    action: "visit.corrected",
    entityType: "visit",
    entityId: visit.id,
    before: { status: visit.status },
    after: { status: to },
  });
}

/** The visit completed by starting `visit`, if nothing has happened to it since. */
async function lockReplaced(tx: Tx, visit: repo.VisitRow, reopenVisitId: string) {
  const replaced =
    visit.replacedVisitId === reopenVisitId
      ? await repo.lockVisitRow(tx, visit.clinicId, reopenVisitId)
      : undefined;
  const latest = replaced
    ? await selectLatestStatusEvent(tx, visit.clinicId, reopenVisitId)
    : undefined;
  if (replaced?.status !== "completed" || !latest?.isAuto) {
    throw new AppError("stale_version", { detail: "The previous visit has changed" });
  }
  return replaced;
}

/** Fixes a status set by mistake. `correctionsOf` is the whole list of what can be fixed. */
export function correctVisit(
  ctx: ClinicCtx,
  visitId: string,
  body: CorrectVisitRequest,
): Promise<QueueVisit> {
  return withQueueTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    await lockCounter(tx, clinicId); // it may reopen a visit: serialise with new ones
    const today = await clinicDateOf(tx, clinicId);
    const visit = await lockVisit(tx, clinicId, visitId);
    assertVersion(visit.version, body.expectedVersion);
    const isEarlierDay = visit.clinicDate !== today;
    if (!correctionsOf({ ...visit, isEarlierDay }).includes(body.to)) {
      throw new AppError("invalid_transition", {
        detail: `A ${visit.status} visit cannot be corrected to ${body.to}`,
      });
    }
    const replaced = body.reopenVisitId
      ? await lockReplaced(tx, visit, body.reopenVisitId)
      : undefined;
    await applyCorrection(tx, ctx, visit, body.to);
    if (replaced) {
      await applyCorrection(tx, ctx, replaced, "consulting");
    }
    await sendSignal(tx, "visit", visitId, visit.doctorId);
    return loadVisit(tx, clinicId, visitId, today);
  });
}
