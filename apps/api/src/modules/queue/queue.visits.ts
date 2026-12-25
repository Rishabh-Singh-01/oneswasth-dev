import type { AddToQueueRequest, CreateVisitRequest, QueueVisit } from "@oneswasth/shared";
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
import { earlierVisitToResolve, resolveEarlier } from "./queue.earlier";
import {
  assertDayOpen,
  ensureQueueDay,
  lockActiveDoctor,
  lockCounter,
  lockQueueDays,
  lockVisit,
  setCounter,
  withQueueTx,
} from "./queue.locks";
import { lastPosition } from "./queue.order";
import * as repo from "./queue.repo";
import { sendSignal } from "./queue.signal";
import { fieldsFor, recordStatusEvents } from "./queue.status";

/** Where a new visit goes: no doctor yet, a doctor's name only, or a place in their queue. */
type Placement = { doctorId: string | null; queueDayId: string | null };

/**
 * Takes the locks for a new visit in the module's order, ends the earlier visit if there is one,
 * and checks the doctor.
 */
async function preparePlacement(
  tx: Tx,
  ctx: ClinicCtx,
  body: CreateVisitRequest,
  today: string,
): Promise<Placement> {
  const { clinicId } = ctx;
  const earlier = await earlierVisitToResolve(tx, clinicId, body, today);
  const doctorId = body.doctorId ?? null;
  if (doctorId) {
    foundOr404((await selectDoctors(tx, clinicId, today, doctorId))[0]);
  }
  const queueDayId =
    doctorId && body.addToQueue ? await ensureQueueDay(tx, clinicId, doctorId, today) : null;
  await lockQueueDays(tx, clinicId, [earlier?.queueDayId ?? null, queueDayId]);
  if (earlier && body.resolveEarlier) {
    const locked = foundOr404(await repo.lockVisitRow(tx, clinicId, earlier.id));
    await resolveEarlier(tx, ctx, locked, body.resolveEarlier);
  }
  if (doctorId && queueDayId) {
    await assertAssignable(tx, clinicId, doctorId, today);
  } else if (doctorId) {
    await lockActiveDoctor(tx, clinicId, doctorId);
  }
  return { doctorId, queueDayId };
}

async function insertNewVisit(
  tx: Tx,
  ctx: ClinicCtx,
  body: CreateVisitRequest,
  place: Placement & { visitNumber: number; today: string },
): Promise<void> {
  const { clinicId } = ctx;
  const { doctorId, queueDayId, visitNumber } = place;
  const at = new Date();
  const queued = queueDayId
    ? {
        status: "waiting" as const,
        position: await lastPosition(tx, clinicId, queueDayId),
        waitingAt: at,
      }
    : { status: "registered" as const };
  const visit = await repo.insertVisit(tx, {
    id: body.id,
    clinicId,
    visitNumber,
    patientId: body.patientId,
    doctorId,
    queueDayId,
    visitType: "walk_in",
    ...queued,
    clinicDate: place.today,
    reason: body.reason ?? null,
    registeredAt: at,
    createdBy: actorOf(ctx),
  });
  if (!visit) {
    throw new AppError("validation_failed", { detail: "The id is already in use" });
  }
  await recordStatusEvents(tx, ctx, [{ visit, from: null, to: "registered" }]);
  await recordAudit(tx, ctx, {
    action: "visit.registered",
    entityType: "visit",
    entityId: visit.id,
    after: { visitNumber, patientId: body.patientId, ...(doctorId ? { doctorId } : {}) },
  });
  if (queueDayId) {
    await recordStatusEvents(tx, ctx, [{ visit, from: "registered", to: "waiting" }]);
    await auditQueued(tx, ctx, visit.id, doctorId);
  }
}

/**
 * Creates a visit for a patient who arrived, and normally puts them in a queue in the same step.
 * The counter lock serialises this with closing the day and with every other new visit.
 */
export function createVisit(
  ctx: ClinicCtx,
  body: CreateVisitRequest,
): Promise<{ visit: QueueVisit; created: boolean }> {
  return withQueueTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const visitNumber = (await lockCounter(tx, clinicId)) + 1;
    const today = await clinicDateOf(tx, clinicId);
    const existing = await repo.selectVisit(tx, clinicId, body.id);
    if (existing && existing.patientId !== body.patientId) {
      throw new AppError("validation_failed", { detail: "The id is already in use" });
    }
    if (!existing) {
      foundOr404(await repo.selectPatientId(tx, clinicId, body.patientId));
      await assertDayOpen(tx, clinicId, today);
      const place = await preparePlacement(tx, ctx, body, today);
      await insertNewVisit(tx, ctx, body, { ...place, visitNumber, today });
      await setCounter(tx, clinicId, visitNumber);
      await sendSignal(tx, "visit", body.id, place.doctorId);
    }
    return { visit: await loadVisit(tx, clinicId, body.id, today), created: !existing };
  });
}

const auditQueued = (tx: Tx, ctx: ClinicCtx, visitId: string, doctorId: string | null) =>
  recordAudit(tx, ctx, {
    action: "visit.queued",
    entityType: "visit",
    entityId: visitId,
    before: { status: "registered" },
    after: { status: "waiting", doctorId },
  });

/** Puts a patient who arrived earlier today into a doctor's queue. */
export function addToQueue(
  ctx: ClinicCtx,
  visitId: string,
  body: AddToQueueRequest,
): Promise<QueueVisit> {
  return withQueueTx(ctx, async (tx) => {
    const { clinicId } = ctx;
    const { doctorId } = body;
    await lockCounter(tx, clinicId);
    const today = await clinicDateOf(tx, clinicId);
    foundOr404(await repo.selectVisit(tx, clinicId, visitId));
    foundOr404((await selectDoctors(tx, clinicId, today, doctorId))[0]);
    await assertDayOpen(tx, clinicId, today);
    const queueDayId = await ensureQueueDay(tx, clinicId, doctorId, today);
    const visit = await lockVisit(tx, clinicId, visitId, queueDayId);
    assertVersion(visit.version, body.expectedVersion);
    if (visit.status !== "registered") {
      throw new AppError("invalid_transition", { detail: `The visit is ${visit.status}` });
    }
    assertToday(visit, today);
    await assertAssignable(tx, clinicId, doctorId, today);
    await repo.updateVisit(tx, visit, actorOf(ctx), {
      ...fieldsFor(visit, "waiting", new Date()),
      doctorId,
      queueDayId,
      position: await lastPosition(tx, clinicId, queueDayId),
    });
    await recordStatusEvents(tx, ctx, [{ visit, to: "waiting" }]);
    await auditQueued(tx, ctx, visitId, doctorId);
    await sendSignal(tx, "visit", visitId, doctorId);
    return loadVisit(tx, clinicId, visitId, today);
  });
}
