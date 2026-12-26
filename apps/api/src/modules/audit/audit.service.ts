import { newId } from "@oneswasth/shared";
import type { ClinicCtx, Tx } from "../../db/with-clinic-tx";
import { diffChanged, type Fields } from "./audit.diff";
import { insertAuditEvent } from "./audit.repo";

/** Extend as phases add auditable actions. */
type AuditAction =
  | "clinic.created"
  | "clinic.subscription_changed"
  | "clinic.suspended"
  | "clinic.reinstated"
  | "user.created"
  | "user.role_added"
  | "user.password_reset"
  | "user.password_changed"
  | "user.deactivated"
  | "user.reactivated"
  | "user.updated"
  | "clinic.profile_updated"
  | "clinic.settings_updated"
  | "clinic.hours_updated"
  | "clinic.date_exception_added"
  | "clinic.date_exception_cancelled"
  | "clinic.setup_status_changed"
  | "doctor.profile_updated"
  | "doctor.schedule_updated"
  | "membership.deactivated"
  | "membership.reactivated"
  | "patient.registered"
  | "patient.updated"
  | "patient_correction.suggested"
  | "patient_correction.applied"
  | "patient_correction.dismissed"
  | "visit.registered"
  | "consultation_note.added"
  | "visit.queued"
  | "visit.consulting_started"
  | "visit.completed"
  | "visit.cancelled"
  | "visit.corrected"
  | "visit.reordered"
  | "visit.reassigned"
  | "doctor.availability_changed"
  | "doctor.date_exception_added"
  | "doctor.date_exception_cancelled"
  | "appointment.booked"
  | "appointment.rescheduled"
  | "appointment.updated"
  | "appointment.arrived"
  | "appointment.completed"
  | "appointment.cancelled"
  | "appointment.no_show"
  | "appointment.kept"
  | "appointment.corrected"
  | "appointment.flagged"
  | "follow_up.created"
  | "follow_up.updated"
  | "follow_up.completed"
  | "follow_up.cancelled"
  | "follow_up.reopened"
  | "follow_up.linked"
  | "follow_up.call_logged"
  | "document.uploaded"
  | "document.corrected"
  | "document.replaced"
  | "document.marked_error"
  | "document.restored"
  | "document.viewed"
  | "clinic_day.closed"
  | "clinic_day.reopened";

type AuditInput = {
  action: AuditAction;
  entityType: string;
  entityId: string;
  before?: Fields | null;
  after?: Fields | null;
};

/**
 * Write an audit event inside the caller's transaction, so it commits or rolls back with the
 * change it describes. Actor, roles, clinic and request id come from `ctx`. `before`/`after` are
 * reduced to the changed keys; never pass passwords, tokens or note bodies.
 */
export async function recordAudit(tx: Tx, ctx: ClinicCtx, input: AuditInput): Promise<void> {
  const { before, after } = diffChanged(input.before, input.after);
  await insertAuditEvent(tx, {
    id: newId(),
    clinicId: ctx.clinicId,
    actorUserId: ctx.userId,
    actorKind: ctx.actorKind,
    actorRoles: [...ctx.roles],
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    before,
    after,
    requestId: ctx.requestId ?? null,
  });
}
