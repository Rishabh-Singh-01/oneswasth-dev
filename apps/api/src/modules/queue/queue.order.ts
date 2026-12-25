import {
  type MoveVisitRequest,
  newId,
  type QueueVisit,
  type ReassignVisitRequest,
} from "@oneswasth/shared";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { actorOf, assertVersion } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { clinicDateOf } from "../clinic";
import { assertToday } from "./queue.access";
import { assertAssignable } from "./queue.availability";
import { loadVisit } from "./queue.board";
import { selectDoctors } from "./queue.doctors.repo";
import { insertQueueEvent } from "./queue.events.repo";
import { ensureQueueDay, lockVisit, withQueueTx } from "./queue.locks";
import * as repo from "./queue.repo";
import { sendSignal } from "./queue.signal";

/** The end of a queue: after everyone waiting. */
export async function lastPosition(tx: Tx, clinicId: string, queueDayId: string): Promise<number> {
  const waiting = await repo.selectWaitingOrder(tx, clinicId, queueDayId);
  return (waiting.at(-1)?.position ?? 0) + 1;
}

/** Before everyone waiting. */
export async function firstPosition(tx: Tx, clinicId: string, queueDayId: string): Promise<number> {
  const waiting = await repo.selectWaitingOrder(tx, clinicId, queueDayId);
  return (waiting[0]?.position ?? 2) - 1;
}

/** Only a waiting visit of today has a place in a queue. */
function placeOf(visit: repo.VisitRow, today: string) {
  assertToday(visit, today);
  const { status, position, doctorId, queueDayId } = visit;
  if (status !== "waiting" || position === null || !doctorId || !queueDayId) {
    throw new AppError("invalid_transition", { detail: `The visit is ${status}` });
  }
  return { position, doctorId, queueDayId };
}

/** Moves a waiting visit one place. The version stays: only its order changed. */
export function moveVisit(
  ctx: ClinicCtx,
  visitId: string,
  body: MoveVisitRequest,
): Promise<QueueVisit> {
  return withQueueTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const today = await clinicDateOf(tx, clinicId);
    const visit = await lockVisit(tx, clinicId, visitId);
    assertVersion(visit.version, body.expectedVersion);
    const { position, doctorId, queueDayId } = placeOf(visit, today);
    const order = await repo.selectWaitingOrder(tx, clinicId, queueDayId);
    const index = order.findIndex((v) => v.id === visitId);
    const neighbour = order[index + (body.direction === "up" ? -1 : 1)];
    if (!neighbour || neighbour.id !== body.swapWithVisitId) {
      throw new AppError("stale_version", { detail: "The order has changed" });
    }
    await repo.swapPositions(tx, clinicId, { id: visitId, position }, neighbour);
    await insertQueueEvent(tx, {
      id: newId(),
      clinicId,
      visitId,
      kind: "reorder",
      fromDoctorId: doctorId,
      toDoctorId: doctorId,
      fromPosition: position,
      toPosition: neighbour.position,
      actorId: actorOf(ctx),
    });
    await recordAudit(tx, ctx, {
      action: "visit.reordered",
      entityType: "visit",
      entityId: visitId,
      after: { direction: body.direction, swappedWithVisitId: neighbour.id },
    });
    await sendSignal(tx, "visit", visitId, doctorId);
    return loadVisit(tx, clinicId, visitId, today);
  });
}

/** Moves a waiting visit to the end of another doctor's queue. */
export function reassignVisit(
  ctx: ClinicCtx,
  visitId: string,
  body: ReassignVisitRequest,
): Promise<QueueVisit> {
  return withQueueTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const today = await clinicDateOf(tx, clinicId);
    foundOr404(await repo.selectVisit(tx, clinicId, visitId));
    foundOr404((await selectDoctors(tx, clinicId, today, body.doctorId))[0]);
    const targetId = await ensureQueueDay(tx, clinicId, body.doctorId, today);
    const visit = await lockVisit(tx, clinicId, visitId, targetId);
    assertVersion(visit.version, body.expectedVersion);
    const from = placeOf(visit, today);
    if (from.doctorId === body.doctorId) {
      throw new AppError("invalid_transition", { detail: "The visit is already with this doctor" });
    }
    await assertAssignable(tx, clinicId, body.doctorId, today);
    const position = await lastPosition(tx, clinicId, targetId);
    await repo.updateVisit(tx, visit, actorOf(ctx), {
      doctorId: body.doctorId,
      queueDayId: targetId,
      position,
    });
    await insertQueueEvent(tx, {
      id: newId(),
      clinicId,
      visitId,
      kind: "reassign",
      fromDoctorId: from.doctorId,
      toDoctorId: body.doctorId,
      fromPosition: from.position,
      toPosition: position,
      actorId: actorOf(ctx),
    });
    await recordAudit(tx, ctx, {
      action: "visit.reassigned",
      entityType: "visit",
      entityId: visitId,
      before: { doctorId: from.doctorId },
      after: { doctorId: body.doctorId },
    });
    await sendSignal(tx, "visit", visitId, body.doctorId);
    return loadVisit(tx, clinicId, visitId, today);
  });
}
