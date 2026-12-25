import { z } from "zod";
import { NOT_EMPTY, text, Version } from "../contract";
import { IndianPhoneE164, MobileE164 } from "../domain/phone";
import { ReminderChannel } from "../domain/reminder";
import {
  ClinicDate,
  ClinicHoursBlock,
  minutesOf,
  TimeOfDay,
  WeeklyHours,
} from "../domain/schedule";
import { SetupItem } from "../domain/setup";
import { SetupStatus } from "../domain/status";
import { DATE_EXCEPTION_NOTE_MAX } from "../limits";
import { CursorQuery, cursorPage } from "../pagination";

/** A link to the clinic on a map (Google Maps, Apple Maps, …): a full `http(s)` address. */
export const LocationUrl = z
  .string()
  .trim()
  .max(500)
  .pipe(z.url({ protocol: /^https?$/ }));
export type LocationUrl = z.infer<typeof LocationUrl>;

export const ClinicSettings = z.object({
  receptionPhoneE164: z.string().optional(),
  whatsappNumberE164: z.string().optional(),
  locationUrl: z.string().optional(),
  defaultReminderChannel: ReminderChannel,
  version: Version,
});
export type ClinicSettings = z.infer<typeof ClinicSettings>;

export const ClinicResponse = z.object({
  id: z.uuid(),
  code: z.string(),
  name: z.string(),
  address: z.string().optional(),
  city: z.string().optional(),
  /** Lenient on output: rows created by the CLI may hold a number that is not strict E.164. */
  primaryPhoneE164: z.string().optional(),
  email: z.string().optional(),
  timezone: z.string(),
  setupStatus: SetupStatus,
  version: Version,
  settings: ClinicSettings,
});
export type ClinicResponse = z.infer<typeof ClinicResponse>;

/** Omitted = unchanged; `null` clears (API-FIELD-1). `name` can't be cleared. */
export const UpdateClinicRequest = z
  .strictObject({
    expectedVersion: Version,
    name: text(120).optional(),
    address: text(300).nullable().optional(),
    city: text(80).nullable().optional(),
    primaryPhoneE164: IndianPhoneE164.nullable().optional(),
    email: z.string().trim().max(254).pipe(z.email()).nullable().optional(),
  })
  .refine(...NOT_EMPTY);
export type UpdateClinicRequest = z.infer<typeof UpdateClinicRequest>;

export const UpdateClinicSettingsRequest = z
  .strictObject({
    expectedVersion: Version,
    receptionPhoneE164: IndianPhoneE164.nullable().optional(),
    whatsappNumberE164: MobileE164.nullable().optional(),
    locationUrl: LocationUrl.nullable().optional(),
    defaultReminderChannel: ReminderChannel.optional(),
  })
  .refine(...NOT_EMPTY);
export type UpdateClinicSettingsRequest = z.infer<typeof UpdateClinicSettingsRequest>;

export const ClinicHoursResponse = z.object({
  hoursVersion: Version,
  weekly: z.array(ClinicHoursBlock),
});
export type ClinicHoursResponse = z.infer<typeof ClinicHoursResponse>;

export const UpdateClinicHoursRequest = z.strictObject({
  expectedVersion: Version,
  weekly: WeeklyHours,
});
export type UpdateClinicHoursRequest = z.infer<typeof UpdateClinicHoursRequest>;

export const DateExceptionKind = z.enum(["closed", "modified_hours"]);
export type DateExceptionKind = z.infer<typeof DateExceptionKind>;

export const DateException = z.object({
  id: z.uuid(),
  date: ClinicDate,
  kind: DateExceptionKind,
  opensAt: TimeOfDay.optional(),
  closesAt: TimeOfDay.optional(),
  note: z.string().optional(),
});
export type DateException = z.infer<typeof DateException>;

/** `modified_hours` needs both times (opens < closes); `closed` must have neither. */
export const CreateDateExceptionRequest = z
  .strictObject({
    id: z.uuid(),
    date: ClinicDate,
    kind: DateExceptionKind,
    opensAt: TimeOfDay.optional(),
    closesAt: TimeOfDay.optional(),
    note: z.string().trim().max(DATE_EXCEPTION_NOTE_MAX).optional(),
  })
  .superRefine((v, ctx) => {
    const hasTimes = v.opensAt !== undefined || v.closesAt !== undefined;
    if (v.kind === "closed") {
      if (hasTimes) {
        ctx.addIssue({ code: "custom", path: ["kind"], message: "times_not_allowed" });
      }
      return;
    }
    if (v.opensAt === undefined || v.closesAt === undefined) {
      ctx.addIssue({ code: "custom", path: ["opensAt"], message: "times_required" });
    } else if (minutesOf(v.opensAt) >= minutesOf(v.closesAt)) {
      ctx.addIssue({ code: "custom", path: ["closesAt"], message: "end_before_start" });
    }
  });
export type CreateDateExceptionRequest = z.infer<typeof CreateDateExceptionRequest>;

export const DateExceptionListQuery = CursorQuery;
export type DateExceptionListQuery = z.infer<typeof DateExceptionListQuery>;

export const DateExceptionListResponse = cursorPage(DateException);
export type DateExceptionListResponse = z.infer<typeof DateExceptionListResponse>;

export const SetupResponse = z.object({
  status: SetupStatus,
  isComplete: z.boolean(),
  items: z.array(z.object({ item: SetupItem, done: z.boolean() })),
});
export type SetupResponse = z.infer<typeof SetupResponse>;
