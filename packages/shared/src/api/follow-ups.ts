import { z } from "zod";
import { Instant, NOT_EMPTY, text, Version } from "../contract";
import { AppointmentStatus } from "../domain/appointment";
import {
  CallOutcome,
  FOLLOW_UPS_PER_VISIT_MAX,
  FollowUpDueState,
  FollowUpStatus,
} from "../domain/follow-up";
import { Gender } from "../domain/patient";
import { ReminderChannel } from "../domain/reminder";
import { ClinicDate } from "../domain/schedule";
import { VisitStatus } from "../domain/visit";
import { FOLLOW_UP_INSTRUCTIONS_MAX, REASON_MAX } from "../limits";
import { CursorQuery, cursorPage } from "../pagination";

/** Health data, like the cancel reason: never in audit rows, logs or live updates. */
const Instructions = text(FOLLOW_UP_INSTRUCTIONS_MAX);

export const FollowUp = z.object({
  id: z.uuid(),
  status: FollowUpStatus,
  dueDate: ClinicDate,
  /** Only while it is active. */
  dueState: FollowUpDueState.optional(),
  instructions: z.string().optional(),
  /** What was chosen. It does not say that anything was sent. */
  reminderChannel: ReminderChannel,
  patient: z.object({
    id: z.uuid(),
    patientNumber: z.number().int(),
    fullName: z.string(),
    ageYears: z.number().int().optional(),
    gender: Gender.optional(),
    mobileE164: z.string().optional(),
  }),
  /** Missing: nobody has taken it. */
  assignedDoctorId: z.uuid().optional(),
  assignedDoctorName: z.string().optional(),
  /** The visit it was created in. */
  sourceVisit: z
    .object({ id: z.uuid(), visitNumber: z.number().int(), clinicDate: ClinicDate })
    .optional(),
  /** The appointment booked from it, unless that was cancelled or missed. */
  appointment: z.object({ id: z.uuid(), status: AppointmentStatus, startsAt: Instant }).optional(),
  /** The visit the patient came back with, unless that was cancelled. */
  resultingVisit: z
    .object({
      id: z.uuid(),
      visitNumber: z.number().int(),
      status: VisitStatus,
      clinicDate: ClinicDate,
    })
    .optional(),
  completedAt: Instant.optional(),
  /** Its visit completed it, so only a correction of the visit makes it active again. */
  completedByVisit: z.boolean(),
  cancelledAt: Instant.optional(),
  cancelReason: z.string().optional(),
  /** The latest phone call. */
  lastCall: z.object({ outcome: CallOutcome, at: Instant }).optional(),
  createdAt: Instant,
  version: Version,
});
export type FollowUp = z.infer<typeof FollowUp>;

/** `linked`: a visit or an appointment was tied to it. */
export const FollowUpEventKind = z.enum(["status", "edited", "linked", "call"]);
export type FollowUpEventKind = z.infer<typeof FollowUpEventKind>;

export const FollowUpEvent = z.object({
  id: z.uuid(),
  kind: FollowUpEventKind,
  at: Instant,
  actorName: z.string(),
  toStatus: FollowUpStatus.optional(),
  /** The due date from then on, when it changed. */
  dueDate: ClinicDate.optional(),
  callOutcome: CallOutcome.optional(),
  isCorrection: z.boolean(),
});
export type FollowUpEvent = z.infer<typeof FollowUpEvent>;

/** With its history, oldest first. */
export const FollowUpDetail = FollowUp.extend({ events: z.array(FollowUpEvent) });
export type FollowUpDetail = z.infer<typeof FollowUpDetail>;

/** The tabs. `due` is overdue and due today. */
export const FollowUpView = z.enum(["due", "upcoming", "completed", "cancelled"]);
export type FollowUpView = z.infer<typeof FollowUpView>;

const viewQuery = CursorQuery.extend({ view: FollowUpView.default("due") });

/** `doctorId=unassigned`: those nobody has taken. */
export const FollowUpListQuery = viewQuery.extend({
  doctorId: z.union([z.uuid(), z.literal("unassigned")]).optional(),
});
export type FollowUpListQuery = z.infer<typeof FollowUpListQuery>;

export const MyFollowUpsQuery = viewQuery;
export type MyFollowUpsQuery = z.infer<typeof MyFollowUpsQuery>;

/** Counts of the active ones, for the same doctor filter as the list. */
export const FollowUpCounts = z.object({
  overdue: z.number().int().min(0),
  dueToday: z.number().int().min(0),
  upcoming: z.number().int().min(0),
  /** Due in the seven days after today. */
  nextSevenDays: z.number().int().min(0),
  /** Due or overdue, with a phone call as the reminder. */
  callsToMake: z.number().int().min(0),
});
export type FollowUpCounts = z.infer<typeof FollowUpCounts>;

/** Due and upcoming: earliest due date first. Completed and cancelled: newest first. */
export const FollowUpListResponse = cursorPage(FollowUp).extend({
  /** Today at the clinic. */
  clinicDate: ClinicDate,
  counts: FollowUpCounts,
});
export type FollowUpListResponse = z.infer<typeof FollowUpListResponse>;

/** Due and overdue; for a doctor, their own. */
export const FollowUpCountResponse = z.object({ due: z.number().int().min(0) });
export type FollowUpCountResponse = z.infer<typeof FollowUpCountResponse>;

export const PatientFollowUpListQuery = CursorQuery.extend({
  status: FollowUpStatus.optional(),
  /** Only those created in this visit. */
  visitId: z.uuid().optional(),
});
export type PatientFollowUpListQuery = z.infer<typeof PatientFollowUpListQuery>;

/** Active ones first by due date, then the others, newest first. */
export const PatientFollowUpListResponse = cursorPage(FollowUp).extend({ clinicDate: ClinicDate });
export type PatientFollowUpListResponse = z.infer<typeof PatientFollowUpListResponse>;

export const CreateFollowUpRequest = z.strictObject({
  id: z.uuid(),
  patientId: z.uuid(),
  sourceVisitId: z.uuid().optional(),
  assignedDoctorId: z.uuid().optional(),
  dueDate: ClinicDate,
  instructions: Instructions.optional(),
  reminderChannel: ReminderChannel,
});
export type CreateFollowUpRequest = z.infer<typeof CreateFollowUpRequest>;

/** Omitted = unchanged; `null` clears (API-FIELD-1). */
export const UpdateFollowUpRequest = z
  .strictObject({
    expectedVersion: Version,
    dueDate: ClinicDate.optional(),
    instructions: Instructions.nullable().optional(),
    reminderChannel: ReminderChannel.optional(),
    assignedDoctorId: z.uuid().nullable().optional(),
  })
  .refine(...NOT_EMPTY);
export type UpdateFollowUpRequest = z.infer<typeof UpdateFollowUpRequest>;

export const CompleteFollowUpRequest = z.strictObject({ expectedVersion: Version });
export type CompleteFollowUpRequest = z.infer<typeof CompleteFollowUpRequest>;

export const CancelFollowUpRequest = z.strictObject({
  expectedVersion: Version,
  reason: text(REASON_MAX).optional(),
});
export type CancelFollowUpRequest = z.infer<typeof CancelFollowUpRequest>;

export const ReopenFollowUpRequest = z.strictObject({ expectedVersion: Version });
export type ReopenFollowUpRequest = z.infer<typeof ReopenFollowUpRequest>;

/** Without a version: two calls about the same patient do not conflict. */
export const LogCallRequest = z.strictObject({ id: z.uuid(), outcome: CallOutcome });
export type LogCallRequest = z.infer<typeof LogCallRequest>;

/** A follow-up the patient came for or books for, as the screen showed it. */
export const FollowUpRef = z.strictObject({ id: z.uuid(), expectedVersion: Version });
export type FollowUpRef = z.infer<typeof FollowUpRef>;

export const FollowUpRefs = z
  .array(FollowUpRef)
  .max(FOLLOW_UPS_PER_VISIT_MAX)
  .refine((refs) => new Set(refs.map((r) => r.id)).size === refs.length, { message: "duplicate" });

/** The patient's next follow-up, for rows that show no more than that. */
export const NextFollowUp = z.object({
  id: z.uuid(),
  dueDate: ClinicDate,
  dueState: FollowUpDueState,
});
export type NextFollowUp = z.infer<typeof NextFollowUp>;
