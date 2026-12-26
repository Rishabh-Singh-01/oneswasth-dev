import { z } from "zod";
import type { VisitStatus } from "./visit";

export const AppointmentStatus = z.enum([
  "scheduled",
  "arrived",
  "completed",
  "cancelled",
  "no_show",
]);
export type AppointmentStatus = z.infer<typeof AppointmentStatus>;

/**
 * Why a scheduled appointment needs a decision, first match wins. A change of schedule or
 * availability only ever flags: it never cancels or moves anything (PROJECT_SUMMARY §4.10).
 */
export const AttentionReason = z.enum([
  "doctor_inactive",
  "clinic_closed",
  "doctor_on_leave",
  "doctor_absent",
  "outside_schedule",
]);
export type AttentionReason = z.infer<typeof AttentionReason>;

/** Why a doctor has no free slot on a day. */
export const NoSlotsReason = z.enum(["clinic_closed", "doctor_off", "doctor_absent", "full"]);
export type NoSlotsReason = z.infer<typeof NoSlotsReason>;

/** How far ahead an appointment can be booked, counted from today at the clinic. */
export const BOOKING_HORIZON_DAYS = 180;

/** The normal course of an appointment. Anything else is a correction. */
const TRANSITIONS: Record<AppointmentStatus, readonly AppointmentStatus[]> = {
  scheduled: ["arrived", "cancelled", "no_show"],
  arrived: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
  no_show: [],
};

/** DOM-STATE-1: used by the API to validate and by the UI to enable buttons. */
export const canTransitionAppointment = (from: AppointmentStatus, to: AppointmentStatus): boolean =>
  TRANSITIONS[from].includes(to);

/** What the rules below need to know about an appointment. */
type AppointmentFacts = {
  status: AppointmentStatus;
  /** Its visit, if it has one: the one that is not cancelled, else the last. */
  visitStatus?: VisitStatus | null | undefined;
};

/**
 * Reception may cancel an expected patient, or one who arrived but is in no queue (the visit is
 * then cancelled too, unless it already is). For a patient in a queue the visit is cancelled first.
 */
export const canCancelAppointment = ({ status, visitStatus }: AppointmentFacts): boolean =>
  canTransitionAppointment(status, "cancelled") &&
  (status === "scheduled" || visitStatus === "registered" || visitStatus === "cancelled");

type RestorableAppointment = AppointmentFacts & {
  /** The status a cancelled appointment had before. */
  cancelledFrom?: AppointmentStatus | null | undefined;
  /** The appointment's clinic day and today's, `YYYY-MM-DD`. */
  clinicDate: string;
  today: string;
};

/**
 * Whether reception may put an appointment back to Scheduled. An arrival can be undone the same
 * day while the patient is in no queue; a cancellation or no-show while its day is not over. (A
 * completed appointment goes back to Arrived by correcting its visit.)
 */
export function canRestoreAppointment(appointment: RestorableAppointment): boolean {
  const { status, visitStatus, cancelledFrom, clinicDate, today } = appointment;
  switch (status) {
    case "arrived":
      return clinicDate === today && visitStatus === "registered";
    case "no_show":
      return clinicDate >= today;
    case "cancelled":
      return clinicDate >= today && cancelledFrom === "scheduled";
    case "scheduled":
    case "completed":
      return false;
    default:
      return status satisfies never;
  }
}
