import { ageOn, dueStateOf, type FollowUp, type FollowUpEvent } from "@oneswasth/shared";
import type { EventRow, FollowUpRecord, LastCallRow } from "./follow-ups.repo";

const patientOf = (f: FollowUpRecord, today: string): FollowUp["patient"] => {
  const age = ageOn(f, today);
  return {
    id: f.patientId,
    patientNumber: f.patientNumber,
    fullName: f.patientName,
    ...(age === null ? {} : { ageYears: age }),
    ...(f.gender ? { gender: f.gender } : {}),
    ...(f.mobileE164 ? { mobileE164: f.mobileE164 } : {}),
  };
};

/**
 * What it led to, as far as it still counts: not a cancelled or missed one, nor, on one that was
 * made active again, one that is over.
 */
function linksOf(f: FollowUpRecord): Pick<FollowUp, "appointment" | "resultingVisit"> {
  const { appointment, resultingVisit } = f;
  const isOver = (status: string) => f.status === "active" && status === "completed";
  const isGone = (status: string) => status === "cancelled" || status === "no_show";
  const counts = (status: string) => !isGone(status) && !isOver(status);
  return {
    ...(appointment && counts(appointment.status)
      ? { appointment: { ...appointment, startsAt: appointment.startsAt.toISOString() } }
      : {}),
    ...(resultingVisit && counts(resultingVisit.status) ? { resultingVisit } : {}),
  };
}

export function toFollowUp(
  f: FollowUpRecord,
  call: LastCallRow | undefined,
  today: string,
): FollowUp {
  return {
    id: f.id,
    status: f.status,
    dueDate: f.dueDate,
    ...(f.status === "active" ? { dueState: dueStateOf(f.dueDate, today) } : {}),
    ...(f.instructions ? { instructions: f.instructions } : {}),
    reminderChannel: f.reminderChannel,
    patient: patientOf(f, today),
    ...(f.assignedDoctorId ? { assignedDoctorId: f.assignedDoctorId } : {}),
    ...(f.assignedDoctorName ? { assignedDoctorName: f.assignedDoctorName } : {}),
    ...(f.sourceVisit ? { sourceVisit: f.sourceVisit } : {}),
    ...linksOf(f),
    ...(f.completedAt ? { completedAt: f.completedAt.toISOString() } : {}),
    completedByVisit: f.completedByVisit,
    ...(f.cancelledAt ? { cancelledAt: f.cancelledAt.toISOString() } : {}),
    ...(f.cancelReason ? { cancelReason: f.cancelReason } : {}),
    ...(call?.outcome ? { lastCall: { outcome: call.outcome, at: call.at.toISOString() } } : {}),
    createdAt: f.createdAt.toISOString(),
    version: f.version,
  };
}

export const toFollowUpEvent = (e: EventRow): FollowUpEvent => ({
  id: e.id,
  kind: e.kind,
  at: e.at.toISOString(),
  actorName: e.actorName,
  ...(e.toStatus ? { toStatus: e.toStatus } : {}),
  ...(e.dueDate ? { dueDate: e.dueDate } : {}),
  ...(e.callOutcome ? { callOutcome: e.callOutcome } : {}),
  isCorrection: e.isCorrection,
});
