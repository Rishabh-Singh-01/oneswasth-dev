import { z } from "zod";
import { Instant, text, Version } from "../contract";
import { Availability } from "../domain/availability";
import { Gender } from "../domain/patient";
import { ClinicDate } from "../domain/schedule";
import { VisitStatus, VisitType } from "../domain/visit";
import { REASON_MAX } from "../limits";
import { FollowUpRefs } from "./follow-ups";

/** Reason for the visit, or for cancelling it. Health data: never in audit rows or logs. */
const Reason = text(REASON_MAX);

const VisitPatient = z.object({
  id: z.uuid(),
  patientNumber: z.number().int(),
  fullName: z.string(),
  ageYears: z.number().int().optional(),
  gender: Gender.optional(),
});

/** One visit as the queue screens show it. A waiting list is sorted; the rank is the index. */
export const QueueVisit = z.object({
  id: z.uuid(),
  visitNumber: z.number().int(),
  type: VisitType,
  /** The time of the appointment the patient came for. */
  appointmentAt: Instant.optional(),
  status: VisitStatus,
  clinicDate: ClinicDate,
  patient: VisitPatient,
  /** Missing only while a registered visit has no doctor yet. */
  doctorId: z.uuid().optional(),
  doctorName: z.string().optional(),
  reason: z.string().optional(),
  registeredAt: Instant,
  waitingAt: Instant.optional(),
  consultingAt: Instant.optional(),
  completedAt: Instant.optional(),
  cancelledAt: Instant.optional(),
  /** The status a cancelled visit had before; a correction can bring it back. */
  cancelledFrom: VisitStatus.optional(),
  /** Consulting only: the visit that was completed automatically when this one started. */
  replacedVisitId: z.uuid().optional(),
  version: Version,
});
export type QueueVisit = z.infer<typeof QueueVisit>;

export const DoctorAvailability = z.object({
  doctorId: z.uuid(),
  status: Availability,
  /** When it was set today; missing when nobody changed it. */
  updatedAt: Instant.optional(),
});
export type DoctorAvailability = z.infer<typeof DoctorAvailability>;

export const DoctorAvailabilityListResponse = z.object({ items: z.array(DoctorAvailability) });
export type DoctorAvailabilityListResponse = z.infer<typeof DoctorAvailabilityListResponse>;

/** `expectedStatus` is what the screen showed: another value now is 409 `stale_version`. */
export const SetAvailabilityRequest = z.strictObject({
  status: Availability,
  expectedStatus: Availability,
});
export type SetAvailabilityRequest = z.infer<typeof SetAvailabilityRequest>;

/** One doctor's queue today. */
export const DoctorQueue = z.object({
  doctorId: z.uuid(),
  fullName: z.string(),
  specialization: z.string().optional(),
  room: z.string().optional(),
  /** False for a deactivated doctor, who is listed only while open visits are left. */
  isActive: z.boolean(),
  availability: DoctorAvailability,
  consulting: QueueVisit.optional(),
  waiting: z.array(QueueVisit),
  completedCount: z.number().int().min(0),
});
export type DoctorQueue = z.infer<typeof DoctorQueue>;

export const ClinicDayClosure = z.object({
  id: z.uuid(),
  clinicDate: ClinicDate,
  closedAt: Instant,
  closedBy: z.string(),
  /** Set once the day was opened again. */
  reopenedAt: Instant.optional(),
});
export type ClinicDayClosure = z.infer<typeof ClinicDayClosure>;

const boardFields = {
  clinicDate: ClinicDate,
  /** The server's clock, so waiting times do not depend on the device's. */
  serverTime: Instant,
  /** Present while the clinic day is closed. */
  closure: ClinicDayClosure.optional(),
};

/** A patient who is expected today and has not arrived. */
export const ExpectedAppointment = z.object({
  id: z.uuid(),
  patientId: z.uuid(),
  doctorId: z.uuid(),
  doctorName: z.string(),
  startsAt: Instant,
  version: Version,
});
export type ExpectedAppointment = z.infer<typeof ExpectedAppointment>;

/** Everything reception's queue screen shows, in one read. */
export const QueueBoard = z.object({
  ...boardFields,
  doctors: z.array(DoctorQueue),
  /** Arrived today, not in a queue yet (`registered`). */
  arrived: z.array(QueueVisit),
  /** Still open from an earlier clinic day, oldest first. */
  earlier: z.array(QueueVisit),
  /** Completed or cancelled today, latest first. */
  finished: z.array(QueueVisit),
  /** Today's appointments that are still Scheduled, by time. */
  expected: z.array(ExpectedAppointment),
});
export type QueueBoard = z.infer<typeof QueueBoard>;

export const MyQueueResponse = z.object({
  ...boardFields,
  queue: DoctorQueue,
  /** Average length of today's completed consultations; missing when there are none. */
  averageConsultMin: z.number().int().min(0).optional(),
  /** The next appointment today that has not arrived. */
  nextAppointment: z.object({ startsAt: Instant, patientName: z.string() }).optional(),
});
export type MyQueueResponse = z.infer<typeof MyQueueResponse>;

/** How a visit left open on an earlier day ended. */
export const ResolveEarlierVisit = z.strictObject({
  visitId: z.uuid(),
  expectedVersion: Version,
  to: z.enum(["completed", "cancelled"]),
});

/** `addToQueue: false` records the arrival only; the doctor is then optional. */
export const CreateVisitRequest = z
  .strictObject({
    id: z.uuid(),
    patientId: z.uuid(),
    doctorId: z.uuid().optional(),
    reason: Reason.optional(),
    addToQueue: z.boolean(),
    /** Needed when the patient still has an active visit from an earlier day. */
    resolveEarlier: ResolveEarlierVisit.optional(),
    /** The patient came for this appointment of today: it becomes Arrived in the same step. */
    appointment: z.strictObject({ id: z.uuid(), expectedVersion: Version }).optional(),
    /** The follow-ups the patient came for. They complete when this visit does. */
    followUps: FollowUpRefs.optional(),
  })
  .refine((v) => !v.addToQueue || v.doctorId !== undefined, {
    path: ["doctorId"],
    message: "required",
  });
export type CreateVisitRequest = z.infer<typeof CreateVisitRequest>;

export const AddToQueueRequest = z.strictObject({
  expectedVersion: Version,
  doctorId: z.uuid(),
  /** The follow-ups the patient came for, if they were not named on arrival. */
  followUps: FollowUpRefs.optional(),
});
export type AddToQueueRequest = z.infer<typeof AddToQueueRequest>;

/**
 * Swaps two neighbours. `swapWithVisitId` is who the screen shows right above (`up`) or below
 * (`down`); anyone else there now is 409 `stale_version`, so a repeated call cannot swap them back.
 */
export const MoveVisitRequest = z.strictObject({
  expectedVersion: Version,
  direction: z.enum(["up", "down"]),
  swapWithVisitId: z.uuid(),
});
export type MoveVisitRequest = z.infer<typeof MoveVisitRequest>;

export const ReassignVisitRequest = z.strictObject({
  expectedVersion: Version,
  doctorId: z.uuid(),
});
export type ReassignVisitRequest = z.infer<typeof ReassignVisitRequest>;

/**
 * `expectedConsultingVisitId` is who the screen shows in consultation (`null`: nobody). Starting
 * completes that visit, so if it is someone else by now the call is 409 `stale_version`.
 */
export const StartConsultingRequest = z.strictObject({
  expectedVersion: Version,
  expectedConsultingVisitId: z.uuid().nullable(),
});
export type StartConsultingRequest = z.infer<typeof StartConsultingRequest>;

export const CompleteVisitRequest = z.strictObject({ expectedVersion: Version });
export type CompleteVisitRequest = z.infer<typeof CompleteVisitRequest>;

export const CancelVisitRequest = z.strictObject({
  expectedVersion: Version,
  reason: Reason.optional(),
});
export type CancelVisitRequest = z.infer<typeof CancelVisitRequest>;

/** Fixes a wrong status (`correctionsOf` lists what is possible). */
export const CorrectVisitRequest = z
  .strictObject({
    expectedVersion: Version,
    to: VisitStatus,
    /** With `to: "waiting"`: also reopen the visit that was completed when this one started. */
    reopenVisitId: z.uuid().optional(),
  })
  .refine((v) => v.reopenVisitId === undefined || v.to === "waiting", {
    path: ["reopenVisitId"],
    message: "not_allowed",
  });
export type CorrectVisitRequest = z.infer<typeof CorrectVisitRequest>;

export const CloseClinicDayRequest = z.strictObject({ id: z.uuid() });
export type CloseClinicDayRequest = z.infer<typeof CloseClinicDayRequest>;

export const ReopenClinicDayRequest = z.strictObject({ closureId: z.uuid() });
export type ReopenClinicDayRequest = z.infer<typeof ReopenClinicDayRequest>;
