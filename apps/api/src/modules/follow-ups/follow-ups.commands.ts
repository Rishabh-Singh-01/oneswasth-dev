import {
  addDays,
  type CancelFollowUpRequest,
  type CompleteFollowUpRequest,
  type CreateFollowUpRequest,
  canReopenFollowUp,
  canTransitionFollowUp,
  FOLLOW_UP_HORIZON_DAYS,
  type FollowUp,
  type LogCallRequest,
  type ReopenFollowUpRequest,
  type UpdateFollowUpRequest,
} from "@oneswasth/shared";
import { sendSignal } from "../../db/live-signal";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import {
  actorOf,
  assertVersion,
  definedFields,
  hasChanges,
  idInUse,
} from "../../lib/service-utils";
import { recordAudit } from "../audit";
import { lockClinicForQueue } from "../calendar";
import { clinicDateOf } from "../clinic";
import {
  applyFollowUpStatus,
  changeFollowUp,
  type FollowUpRow,
  recordFollowUpEvent,
} from "../follow-up-links";
import { assertPatientExists, assertVisitOfPatient, lockActiveDoctor } from "../queue";
import { loadFollowUp } from "./follow-ups.lists";
import * as repo from "./follow-ups.repo";

/** Every command starts with the clinic's lock and ends with the follow-up's (BE-TX-3). */
const withFollowUpTx = <T>(ctx: ClinicCtx, fn: (tx: Tx, today: string) => Promise<T>) =>
  withClinicTx(ctx, async (tx) => {
    await lockClinicForQueue(tx, ctx.clinicId);
    return fn(tx, await clinicDateOf(tx, ctx.clinicId));
  });

function assertDueDate(dueDate: string, today: string): void {
  if (dueDate < today || dueDate > addDays(today, FOLLOW_UP_HORIZON_DAYS)) {
    throw new AppError("validation_failed", {
      detail: "The due date must be from today to two years ahead",
      errors: [{ path: "dueDate", message: "out_of_range" }],
    });
  }
}

const refuse = (followUp: FollowUpRow, detail = `The follow-up is ${followUp.status}`) =>
  new AppError("invalid_transition", { detail });

async function insertNew(tx: Tx, ctx: ClinicCtx, body: CreateFollowUpRequest, today: string) {
  const { clinicId } = ctx;
  const { id, patientId, sourceVisitId, assignedDoctorId, dueDate, reminderChannel } = body;
  await assertPatientExists(tx, clinicId, patientId);
  assertDueDate(dueDate, today);
  if (sourceVisitId) {
    await assertVisitOfPatient(tx, clinicId, sourceVisitId, patientId);
  }
  if (assignedDoctorId) {
    await lockActiveDoctor(tx, clinicId, assignedDoctorId);
  }
  const inserted = await repo.insertFollowUp(tx, {
    id,
    clinicId,
    patientId,
    sourceVisitId: sourceVisitId ?? null,
    assignedDoctorId: assignedDoctorId ?? null,
    dueDate,
    instructions: body.instructions ?? null,
    reminderChannel,
    createdBy: actorOf(ctx),
  });
  if (!inserted) {
    throw idInUse();
  }
  await recordFollowUpEvent(tx, ctx, {
    followUpId: id,
    kind: "status",
    toStatus: "active",
    dueDate,
    assignedDoctorId: assignedDoctorId ?? null,
  });
  await recordAudit(tx, ctx, {
    action: "follow_up.created",
    entityType: "follow_up",
    entityId: id,
    after: definedFields({ patientId, sourceVisitId, assignedDoctorId, dueDate, reminderChannel }),
  });
  await sendSignal(tx, "follow_up", id, assignedDoctorId ?? null);
}

/** `created` is false for a retry of the same id. */
export function createFollowUp(
  ctx: ClinicCtx,
  body: CreateFollowUpRequest,
): Promise<{ followUp: FollowUp; created: boolean }> {
  return withFollowUpTx(ctx, async (tx, today) => {
    const { clinicId } = ctx;
    const existing = await repo.selectFollowUpView(tx, clinicId, body.id);
    if (existing && existing.patientId !== body.patientId) {
      throw idInUse();
    }
    if (!existing) {
      await insertNew(tx, ctx, body, today);
    }
    return { followUp: await loadFollowUp(tx, clinicId, body.id, today), created: !existing };
  });
}

/** History and audit of an edit; the text of the instructions is in neither. */
async function recordEdit(
  tx: Tx,
  ctx: ClinicCtx,
  before: FollowUpRow,
  after: Pick<FollowUpRow, "dueDate" | "reminderChannel" | "assignedDoctorId" | "instructions">,
) {
  const hasNewDate = after.dueDate !== before.dueDate;
  const hasNewDoctor = after.assignedDoctorId !== before.assignedDoctorId;
  await recordFollowUpEvent(tx, ctx, {
    followUpId: before.id,
    kind: "edited",
    dueDate: hasNewDate ? after.dueDate : null,
    assignedDoctorId: hasNewDoctor ? after.assignedDoctorId : null,
  });
  const factsOf = (f: typeof after) => ({
    dueDate: f.dueDate,
    reminderChannel: f.reminderChannel,
    assignedDoctorId: f.assignedDoctorId,
  });
  await recordAudit(tx, ctx, {
    action: "follow_up.updated",
    entityType: "follow_up",
    entityId: before.id,
    before: factsOf(before),
    after: {
      ...factsOf(after),
      ...(after.instructions === before.instructions ? {} : { instructionsChanged: true }),
    },
  });
  await sendSignal(tx, "follow_up", before.id, after.assignedDoctorId);
  if (hasNewDoctor && before.assignedDoctorId) {
    await sendSignal(tx, "follow_up", before.id, before.assignedDoctorId);
  }
}

/** Edits an active follow-up. A past due date may stay as it is; a new one starts from today. */
export function updateFollowUp(
  ctx: ClinicCtx,
  id: string,
  body: UpdateFollowUpRequest,
): Promise<FollowUp> {
  return withFollowUpTx(ctx, async (tx, today) => {
    const { clinicId } = ctx;
    const { expectedVersion, ...patch } = body;
    const seen = foundOr404(await repo.selectFollowUpView(tx, clinicId, id));
    if (patch.assignedDoctorId && patch.assignedDoctorId !== seen.assignedDoctorId) {
      await lockActiveDoctor(tx, clinicId, patch.assignedDoctorId);
    }
    const stored = foundOr404(await repo.lockFollowUp(tx, clinicId, id));
    assertVersion(stored.version, expectedVersion);
    if (stored.status !== "active") {
      throw refuse(stored);
    }
    if (patch.dueDate && patch.dueDate !== stored.dueDate) {
      assertDueDate(patch.dueDate, today);
    }
    const before = {
      dueDate: stored.dueDate,
      reminderChannel: stored.reminderChannel,
      assignedDoctorId: stored.assignedDoctorId,
      instructions: stored.instructions,
    };
    const after = { ...before, ...definedFields(patch) };
    if (hasChanges(before, after)) {
      await changeFollowUp(tx, ctx, stored, after);
      await recordEdit(tx, ctx, stored, after);
    }
    return loadFollowUp(tx, clinicId, id, today);
  });
}

type Close = { id: string; expectedVersion: number; reason?: string | undefined };

const closeFollowUp = (ctx: ClinicCtx, to: "completed" | "cancelled", close: Close) =>
  withFollowUpTx(ctx, async (tx, today) => {
    const followUp = foundOr404(await repo.lockFollowUp(tx, ctx.clinicId, close.id));
    assertVersion(followUp.version, close.expectedVersion);
    if (!canTransitionFollowUp(followUp.status, to)) {
      throw refuse(followUp);
    }
    await applyFollowUpStatus(tx, ctx, { followUp, to, reason: close.reason });
    return loadFollowUp(tx, ctx.clinicId, close.id, today);
  });

/** By hand, when no visit completes it. */
export const completeFollowUp = (
  ctx: ClinicCtx,
  id: string,
  body: CompleteFollowUpRequest,
): Promise<FollowUp> => closeFollowUp(ctx, "completed", { id, ...body });

export const cancelFollowUp = (
  ctx: ClinicCtx,
  id: string,
  body: CancelFollowUpRequest,
): Promise<FollowUp> => closeFollowUp(ctx, "cancelled", { id, ...body });

/** Undoes a completion or cancellation somebody made. */
export function reopenFollowUp(
  ctx: ClinicCtx,
  id: string,
  body: ReopenFollowUpRequest,
): Promise<FollowUp> {
  return withFollowUpTx(ctx, async (tx, today) => {
    const followUp = foundOr404(await repo.lockFollowUp(tx, ctx.clinicId, id));
    assertVersion(followUp.version, body.expectedVersion);
    if (!canReopenFollowUp(followUp)) {
      throw refuse(
        followUp,
        followUp.completedByVisit ? "Its visit completed it: correct the visit" : undefined,
      );
    }
    await applyFollowUpStatus(tx, ctx, { followUp, to: "active" });
    return loadFollowUp(tx, ctx.clinicId, id, today);
  });
}

/** Notes what came of a phone call. It changes neither the status nor the version. */
export function logCall(ctx: ClinicCtx, id: string, body: LogCallRequest): Promise<FollowUp> {
  return withFollowUpTx(ctx, async (tx, today) => {
    const followUp = foundOr404(await repo.lockFollowUp(tx, ctx.clinicId, id));
    if (followUp.status !== "active") {
      throw refuse(followUp);
    }
    if (followUp.reminderChannel !== "phone") {
      throw refuse(followUp, "The patient is not reminded by phone");
    }
    const { id: callId, outcome } = body;
    const isNew = await recordFollowUpEvent(tx, ctx, {
      id: callId,
      followUpId: id,
      kind: "call",
      callOutcome: outcome,
    });
    if (isNew) {
      await recordAudit(tx, ctx, {
        action: "follow_up.call_logged",
        entityType: "follow_up",
        entityId: id,
        after: { outcome },
      });
      await sendSignal(tx, "follow_up", id, followUp.assignedDoctorId);
    }
    return loadFollowUp(tx, ctx.clinicId, id, today);
  });
}
