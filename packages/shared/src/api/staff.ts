import { z } from "zod";
import { Role } from "../auth/roles";
import { NOT_EMPTY, text, Version } from "../contract";
import { MobileE164 } from "../domain/phone";
import {
  ClinicDate,
  DoctorScheduleBlock,
  minutesOf,
  TimeOfDay,
  WeeklyBlocks,
} from "../domain/schedule";
import { MembershipStatus } from "../domain/status";
import { DATE_EXCEPTION_NOTE_MAX } from "../limits";
import { CursorQuery, cursorPage } from "../pagination";

/** Slot lengths a doctor can use: 5-minute steps up to an hour. */
const SlotMinutes = z.number().int().min(5).max(60).multipleOf(5);

/** `id` is the doctor's membership id; it is what visits, appointments and follow-ups point to. */
export const DoctorSummary = z.object({
  id: z.uuid(),
  fullName: z.string(),
  roles: z.array(Role),
  status: MembershipStatus,
  specialization: z.string().optional(),
  room: z.string().optional(),
  slotMinutes: SlotMinutes,
  weeklyBlockCount: z.number().int().min(0),
});
export type DoctorSummary = z.infer<typeof DoctorSummary>;

export const DoctorDetail = DoctorSummary.extend({
  registrationNumber: z.string().optional(),
  blocks: z.array(DoctorScheduleBlock),
  /** Still Scheduled within the next 7 days. */
  appointmentsNext7Days: z.number().int().min(0),
  version: Version,
});
export type DoctorDetail = z.infer<typeof DoctorDetail>;

export const DoctorListQuery = CursorQuery;
export type DoctorListQuery = z.infer<typeof DoctorListQuery>;

export const DoctorListResponse = cursorPage(DoctorSummary);
export type DoctorListResponse = z.infer<typeof DoctorListResponse>;

/** Omitted = unchanged; `null` clears (API-FIELD-1). */
export const UpdateDoctorRequest = z
  .strictObject({
    expectedVersion: Version,
    specialization: text(100).nullable().optional(),
    registrationNumber: text(50).nullable().optional(),
    room: text(50).nullable().optional(),
    slotMinutes: SlotMinutes.optional(),
  })
  .refine(...NOT_EMPTY);
export type UpdateDoctorRequest = z.infer<typeof UpdateDoctorRequest>;

export const UpdateDoctorScheduleRequest = z.strictObject({
  expectedVersion: Version,
  blocks: WeeklyBlocks,
});
export type UpdateDoctorScheduleRequest = z.infer<typeof UpdateDoctorScheduleRequest>;

/** What deactivating a doctor changes today. Later phases add counts (API-EVO-1). */
export const DeactivationImpact = z.object({
  activeDoctorsAfter: z.number().int().min(0),
  setupBecomesIncomplete: z.boolean(),
  isSelf: z.boolean(),
  weeklyBlocksKept: z.number().int().min(0),
  waitingVisits: z.number().int().min(0),
  consultingVisits: z.number().int().min(0),
  /** Still Scheduled from now on: kept, and flagged for reception. */
  upcomingAppointments: z.number().int().min(0),
  /** Kept with this doctor; reception can assign them to someone else. */
  activeFollowUps: z.number().int().min(0),
});
export type DeactivationImpact = z.infer<typeof DeactivationImpact>;

/** `modified_hours` replaces the weekly schedule of that day; on a day off it is an extra day. */
export const DoctorDateExceptionKind = z.enum(["unavailable", "modified_hours"]);
export type DoctorDateExceptionKind = z.infer<typeof DoctorDateExceptionKind>;

/** A doctor's day of leave, or a day with other working hours. */
export const DoctorDateException = z.object({
  id: z.uuid(),
  date: ClinicDate,
  kind: DoctorDateExceptionKind,
  startsAt: TimeOfDay.optional(),
  endsAt: TimeOfDay.optional(),
  note: z.string().optional(),
});
export type DoctorDateException = z.infer<typeof DoctorDateException>;

/** `modified_hours` needs both times (start < end); `unavailable` must have neither. */
export const CreateDoctorDateExceptionRequest = z
  .strictObject({
    id: z.uuid(),
    date: ClinicDate,
    kind: DoctorDateExceptionKind,
    startsAt: TimeOfDay.optional(),
    endsAt: TimeOfDay.optional(),
    note: z.string().trim().max(DATE_EXCEPTION_NOTE_MAX).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "unavailable") {
      if (v.startsAt !== undefined || v.endsAt !== undefined) {
        ctx.addIssue({ code: "custom", path: ["kind"], message: "times_not_allowed" });
      }
      return;
    }
    if (v.startsAt === undefined || v.endsAt === undefined) {
      ctx.addIssue({ code: "custom", path: ["startsAt"], message: "times_required" });
    } else if (minutesOf(v.startsAt) >= minutesOf(v.endsAt)) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "end_before_start" });
    }
  });
export type CreateDoctorDateExceptionRequest = z.infer<typeof CreateDoctorDateExceptionRequest>;

export const DoctorDateExceptionListQuery = CursorQuery;
export type DoctorDateExceptionListQuery = z.infer<typeof DoctorDateExceptionListQuery>;

export const DoctorDateExceptionListResponse = cursorPage(DoctorDateException);
export type DoctorDateExceptionListResponse = z.infer<typeof DoctorDateExceptionListResponse>;

/** `id` is the receptionist's membership id. */
export const ReceptionistSummary = z.object({
  id: z.uuid(),
  fullName: z.string(),
  mobileE164: MobileE164,
  status: MembershipStatus,
});
export type ReceptionistSummary = z.infer<typeof ReceptionistSummary>;

export const ReceptionistListQuery = CursorQuery;
export type ReceptionistListQuery = z.infer<typeof ReceptionistListQuery>;

export const ReceptionistListResponse = cursorPage(ReceptionistSummary);
export type ReceptionistListResponse = z.infer<typeof ReceptionistListResponse>;
