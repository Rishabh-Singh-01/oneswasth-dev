import type { AddToQueueRequest, CreateVisitRequest, QueueVisit } from "@oneswasth/shared";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { actorOf, assertVersion } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { clinicDateOf } from "../clinic";
import { assertAssignable } from "./queue.availability";
import { loadVisit } from "./queue.board";
import {
  assertToday,
  fieldsFor,
  lastPosition,
  recordStatusEvents,
  sendSignal,
} from "./queue.changes";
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
import * as repo from "./queue.repo";

/**
 * The visit left open on an earlier day that has to end before a new one starts, if any. A patient
 * who already has an open visit today cannot get a second one.
 */
async function earlierVisitToResolve(
  tx: Tx,
  clinicId: string,
  body: CreateVisitRequest,
  today: string,
): Promise<repo.VisitRow | undefined> {
  const open = await repo.selectOpenVisitsOfPatient(tx, clinicId, body.patientId, body.id);
  if (open.some((v) => v.clinicDate === today)) {
    throw new AppError("duplicate_active_visit", { detail: "The patient has an open visit today" });
  }
  const chosen = open.find((v) => v.id === body.resolveEarlier?.visitId);
  if (body.resolveEarlier && !chosen) {
    throw new AppError("stale_version", { detail: "The earlier visit is no longer open" });
  }
  // `registered` is not active (PROJECT_SUMMARY §4.4): an old arrival does not block a new one.
  if (open.some((v) => v.status !== "registered" && v.id !== chosen?.id)) {
    throw new AppError("duplicate_active_visit", {
      detail: "The patient has an open visit from an earlier day",
    });
  }
  return chosen;
}

/** Ends an earlier day's visit the way reception says it ended. */
async function resolveEarlier(
  tx: Tx,
  ctx: ClinicCtx,
  visit: repo.VisitRow,
  resolution: NonNullable<CreateVisitRequest["resolveEarlier"]>,
): Promise<void> {
  assertVersion(visit.version, resolution.expectedVersion);
  const { to } = resolution;
  if (visit.status === "registered" && to === "completed") {
    throw new AppError("invalid_transition", { detail: "The patient was never in a queue" });
  }
  // Ending it is a correction unless it is a normal step that was only late.
  const isNormal =
    (visit.status === "consulting" && to === "completed") ||
    (visit.status !== "consulting" && to === "cancelled");
  const latest = await repo.selectLatestStatusEvent(tx, ctx.clinicId, visit.id);
  await repo.updateVisit(tx, visit, actorOf(ctx), fieldsFor(visit, to, new Date()));
  await recordStatusEvents(tx, ctx, [
    { visit, to, ...(isNormal || !latest ? {} : { corrects: latest.id }) },
  ]);
  await recordAudit(tx, ctx, {
    action: isNormal ? `visit.${to}` : "visit.corrected",
    entityType: "visit",
    entityId: visit.id,
    before: { status: visit.status },
    after: { status: to },
  });
}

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
    foundOr404((await repo.selectDoctors(tx, clinicId, today, doctorId))[0]);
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
    foundOr404((await repo.selectDoctors(tx, clinicId, today, doctorId))[0]);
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
