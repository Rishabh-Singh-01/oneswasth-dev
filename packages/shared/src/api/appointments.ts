import { z } from "zod";
import { Instant, NOT_EMPTY, text, Version } from "../contract";
import { AppointmentStatus, AttentionReason, NoSlotsReason } from "../domain/appointment";
import { Gender } from "../domain/patient";
import { ClinicDate } from "../domain/schedule";
import { VisitStatus } from "../domain/visit";
import { REASON_MAX } from "../limits";
import { CursorQuery, cursorPage } from "../pagination";
import { FollowUpRef } from "./follow-ups";
import { ResolveEarlierVisit } from "./queue";

/** Reason for the appointment, or for cancelling it. Health data: never in audit rows or logs. */
const Reason = text(REASON_MAX);

export const Appointment = z.object({
  id: z.uuid(),
  status: AppointmentStatus,
  startsAt: Instant,
  slotMinutes: z.number().int(),
  /** The clinic day of `startsAt`. */
  clinicDate: ClinicDate,
  patient: z.object({
    id: z.uuid(),
    patientNumber: z.number().int(),
    fullName: z.string(),
    ageYears: z.number().int().optional(),
    gender: Gender.optional(),
    mobileE164: z.string().optional(),
  }),
  doctorId: z.uuid(),
  doctorName: z.string(),
  reason: z.string().optional(),
  arrivedAt: Instant.optional(),
  /** The status a cancelled appointment had before. */
  cancelledFrom: AppointmentStatus.optional(),
  /** Set while it needs a decision: reschedule, keep or cancel. */
  attentionReason: AttentionReason.optional(),
  /** Its visit once the patient arrived: the one that is not cancelled, else the last. */
  visit: z.object({ id: z.uuid(), status: VisitStatus, version: Version }).optional(),
  version: Version,
});
export type Appointment = z.infer<typeof Appointment>;

/** `date` defaults to today at the clinic. */
export const AppointmentDayQuery = z.object({ date: ClinicDate.optional() });
export type AppointmentDayQuery = z.infer<typeof AppointmentDayQuery>;

/** Every appointment of one clinic day, by time. */
export const AppointmentDayResponse = z.object({
  date: ClinicDate,
  /** Today at the clinic. */
  clinicDate: ClinicDate,
  /** The server's clock, so nothing depends on the device's. */
  serverTime: Instant,
  items: z.array(Appointment),
  /** How many appointments of any day `GET /appointments/attention` lists. */
  attentionCount: z.number().int().min(0),
});
export type AppointmentDayResponse = z.infer<typeof AppointmentDayResponse>;

export const AttentionListQuery = CursorQuery;
export type AttentionListQuery = z.infer<typeof AttentionListQuery>;

/** Flagged from today on, and still Scheduled from an earlier day. Oldest first. */
export const AttentionListResponse = cursorPage(Appointment).extend({
  clinicDate: ClinicDate,
  serverTime: Instant,
});
export type AttentionListResponse = z.infer<typeof AttentionListResponse>;

export const AppointmentPeriod = z.enum(["today", "upcoming", "past"]);
export type AppointmentPeriod = z.infer<typeof AppointmentPeriod>;

export const MyAppointmentsQuery = CursorQuery.extend({
  when: AppointmentPeriod.default("today"),
});
export type MyAppointmentsQuery = z.infer<typeof MyAppointmentsQuery>;

/** The doctor's own, by time; `past` is newest first. */
export const MyAppointmentsResponse = cursorPage(Appointment).extend({
  clinicDate: ClinicDate,
  todayCount: z.number().int().min(0),
  upcomingCount: z.number().int().min(0),
  /** Flagged ones among the upcoming. */
  flaggedCount: z.number().int().min(0),
});
export type MyAppointmentsResponse = z.infer<typeof MyAppointmentsResponse>;

export const DoctorSlotsQuery = z.object({ date: ClinicDate });
export type DoctorSlotsQuery = z.infer<typeof DoctorSlotsQuery>;

/** The free slots of a doctor on a day; without any, `reason` says why. */
export const DoctorSlotsResponse = z.object({
  date: ClinicDate,
  slotMinutes: z.number().int(),
  slots: z.array(Instant),
  reason: NoSlotsReason.optional(),
});
export type DoctorSlotsResponse = z.infer<typeof DoctorSlotsResponse>;

export const CreateAppointmentRequest = z.strictObject({
  id: z.uuid(),
  patientId: z.uuid(),
  doctorId: z.uuid(),
  /** One of the doctor's free slots. */
  startsAt: Instant,
  reason: Reason.optional(),
  /** The follow-up it is booked for: its arrival then links the visit too. */
  followUp: FollowUpRef.optional(),
});
export type CreateAppointmentRequest = z.infer<typeof CreateAppointmentRequest>;

/** Omitted = unchanged; `reason: null` clears it (API-FIELD-1). The patient cannot change. */
export const UpdateAppointmentRequest = z
  .strictObject({
    expectedVersion: Version,
    doctorId: z.uuid().optional(),
    startsAt: Instant.optional(),
    reason: Reason.nullable().optional(),
  })
  .refine(...NOT_EMPTY);
export type UpdateAppointmentRequest = z.infer<typeof UpdateAppointmentRequest>;

export const ArriveAppointmentRequest = z.strictObject({
  expectedVersion: Version,
  /** The id of the visit this creates. */
  visitId: z.uuid(),
  /** Needed when the patient still has an active visit from an earlier day. */
  resolveEarlier: ResolveEarlierVisit.optional(),
});
export type ArriveAppointmentRequest = z.infer<typeof ArriveAppointmentRequest>;

export const CancelAppointmentRequest = z.strictObject({
  expectedVersion: Version,
  reason: Reason.optional(),
});
export type CancelAppointmentRequest = z.infer<typeof CancelAppointmentRequest>;

export const MarkNoShowRequest = z.strictObject({ expectedVersion: Version });
export type MarkNoShowRequest = z.infer<typeof MarkNoShowRequest>;

export const KeepAppointmentRequest = z.strictObject({ expectedVersion: Version });
export type KeepAppointmentRequest = z.infer<typeof KeepAppointmentRequest>;

/** Undoes an arrival, a cancellation or a no-show (`canRestoreAppointment`). */
export const CorrectAppointmentRequest = z.strictObject({
  expectedVersion: Version,
  to: z.literal("scheduled"),
});
export type CorrectAppointmentRequest = z.infer<typeof CorrectAppointmentRequest>;
