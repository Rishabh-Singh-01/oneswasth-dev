import { z } from "zod";
import { Role } from "../auth/roles";
import { MobileE164 } from "../domain/phone";
import { DoctorScheduleBlock, WeeklyBlocks } from "../domain/schedule";
import { MembershipStatus } from "../domain/status";
import { CursorQuery, cursorPage } from "../pagination";

const Version = z.number().int().min(1);
const text = (max: number) => z.string().trim().min(1).max(max);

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
  .refine(
    (v) =>
      Object.keys(v).some((k) => k !== "expectedVersion" && v[k as keyof typeof v] !== undefined),
    {
      message: "empty_update",
    },
  );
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
});
export type DeactivationImpact = z.infer<typeof DeactivationImpact>;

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
