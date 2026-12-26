import type { AppointmentStatus, FollowUpRef, VisitStatus } from "@oneswasth/shared";
import { sendSignal } from "../../db/live-signal";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { assertVersion } from "../../lib/service-utils";
import { recordAudit } from "../audit";
import * as repo from "./follow-up-links.repo";
import {
  applyFollowUpStatus,
  changeFollowUp,
  type FollowUpRow,
  recordFollowUpEvent,
} from "./follow-up-links.status";

/** While what a follow-up is tied to is still open, it cannot be tied to something else. */
const OPEN_VISIT: readonly VisitStatus[] = ["registered", "waiting", "consulting"];
const OPEN_APPOINTMENT: readonly AppointmentStatus[] = ["scheduled", "arrived"];

async function hasOpenVisit(tx: Tx, { clinicId, resultingVisitId }: FollowUpRow) {
  const status = resultingVisitId
    ? await repo.selectVisitStatus(tx, clinicId, resultingVisitId)
    : undefined;
  return status !== undefined && OPEN_VISIT.includes(status);
}

async function hasOpenAppointment(tx: Tx, { clinicId, appointmentId }: FollowUpRow) {
  const status = appointmentId
    ? await repo.selectAppointmentStatus(tx, clinicId, appointmentId)
    : undefined;
  return status !== undefined && OPEN_APPOINTMENT.includes(status);
}

/** What the screen showed must still hold: the patient's own, unchanged, and active. */
function assertUsable(followUp: FollowUpRow, ref: FollowUpRef, patientId: string): void {
  if (followUp.patientId !== patientId) {
    throw new AppError("validation_failed", { detail: "The follow-up is of another patient" });
  }
  assertVersion(followUp.version, ref.expectedVersion);
  if (followUp.status !== "active") {
    throw new AppError("invalid_transition", { detail: `The follow-up is ${followUp.status}` });
  }
}

async function link(
  tx: Tx,
  ctx: ClinicCtx,
  followUp: FollowUpRow,
  to: { visitId: string } | { appointmentId: string },
): Promise<void> {
  const set = "visitId" in to ? { resultingVisitId: to.visitId } : to;
  await changeFollowUp(tx, ctx, followUp, set);
  await recordFollowUpEvent(tx, ctx, { followUpId: followUp.id, kind: "linked", ...to });
  await recordAudit(tx, ctx, {
    action: "follow_up.linked",
    entityType: "follow_up",
    entityId: followUp.id,
    after: to,
  });
  await sendSignal(tx, "follow_up", followUp.id, followUp.assignedDoctorId);
}

type VisitLink = {
  visit: { id: string; patientId: string };
  /** Chosen by reception. */
  refs?: readonly FollowUpRef[] | undefined;
  /** What the patient arrived for: the follow-ups it was booked from come along, unasked. */
  appointmentId?: string | null;
};

/**
 * Ties the follow-ups a patient came for to their visit. They stay active until the visit is
 * completed. Nothing else is tied: a visit never touches a follow-up nobody named.
 */
export async function linkFollowUpsToVisit(
  tx: Tx,
  ctx: ClinicCtx,
  { visit, refs = [], appointmentId = null }: VisitLink,
): Promise<void> {
  if (refs.length === 0 && !appointmentId) {
    return;
  }
  const ids = refs.map((r) => r.id);
  const rows = await repo.lockForVisit(tx, ctx.clinicId, { ids, appointmentId });
  const byId = new Map(rows.map((f) => [f.id, f]));
  for (const ref of refs) {
    const followUp = foundOr404(byId.get(ref.id));
    if (followUp.resultingVisitId !== visit.id) {
      assertUsable(followUp, ref, visit.patientId);
    }
  }
  for (const followUp of rows) {
    if (followUp.resultingVisitId === visit.id) {
      continue; // tied on arrival already
    }
    if (await hasOpenVisit(tx, followUp)) {
      if (!ids.includes(followUp.id)) {
        continue;
      }
      throw new AppError("invalid_transition", {
        detail: "The patient is already here for this follow-up",
      });
    }
    await link(tx, ctx, followUp, { visitId: visit.id });
  }
}

/** Ties a follow-up to the appointment that was just booked from it. */
export async function linkFollowUpToAppointment(
  tx: Tx,
  ctx: ClinicCtx,
  { appointment, ref }: { appointment: { id: string; patientId: string }; ref: FollowUpRef },
): Promise<void> {
  const [row] = await repo.lockFollowUpRows(tx, ctx.clinicId, [ref.id]);
  const followUp = foundOr404(row);
  assertUsable(followUp, ref, appointment.patientId);
  if ((await hasOpenAppointment(tx, followUp)) || (await hasOpenVisit(tx, followUp))) {
    throw new AppError("invalid_transition", {
      detail: "The follow-up already has an appointment or a visit",
    });
  }
  await link(tx, ctx, followUp, { appointmentId: appointment.id });
}

type VisitChange = { visitId: string; from: VisitStatus; to: VisitStatus };

/**
 * Keeps follow-ups in step with the visits they led to: they complete together, and correcting the
 * visit makes the ones it completed active again. Call after the visits and appointments are
 * written.
 */
export async function followUpsFollowVisits(
  tx: Tx,
  ctx: ClinicCtx,
  changes: readonly VisitChange[],
): Promise<void> {
  const relevant = new Map(
    changes
      .filter((c) => (c.to === "completed") !== (c.from === "completed"))
      .map((c) => [c.visitId, c]),
  );
  if (relevant.size === 0) {
    return;
  }
  for (const followUp of await repo.lockOfVisits(tx, ctx.clinicId, [...relevant.keys()])) {
    const change = relevant.get(followUp.resultingVisitId ?? "");
    if (change?.to === "completed" && followUp.status === "active") {
      await applyFollowUpStatus(tx, ctx, { followUp, to: "completed", visitId: change.visitId });
    } else if (change?.from === "completed" && followUp.completedByVisit) {
      await applyFollowUpStatus(tx, ctx, { followUp, to: "active", visitId: change.visitId });
    }
  }
}
