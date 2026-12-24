import type { ClinicHoursResponse, ClinicResponse, DateException } from "@oneswasth/shared";
import { toTimeOfDay } from "../../lib/clinic-date";
import type * as repo from "./clinic.repo";

type ClinicRow = NonNullable<Awaited<ReturnType<typeof repo.lockClinic>>>;
type SettingsRow = NonNullable<Awaited<ReturnType<typeof repo.lockSettings>>>;

export const toClinicResponse = (c: ClinicRow, s: SettingsRow): ClinicResponse => ({
  id: c.id,
  code: c.code,
  name: c.name,
  ...(c.address ? { address: c.address } : {}),
  ...(c.city ? { city: c.city } : {}),
  ...(c.primaryPhone ? { primaryPhoneE164: c.primaryPhone } : {}),
  ...(c.email ? { email: c.email } : {}),
  timezone: c.timezone,
  setupStatus: c.setupStatus,
  version: c.version,
  settings: toSettingsResponse(s),
});

const toSettingsResponse = (s: SettingsRow): ClinicResponse["settings"] => ({
  ...(s.receptionPhoneE164 ? { receptionPhoneE164: s.receptionPhoneE164 } : {}),
  ...(s.whatsappNumberE164 ? { whatsappNumberE164: s.whatsappNumberE164 } : {}),
  ...(s.locationUrl ? { locationUrl: s.locationUrl } : {}),
  defaultReminderChannel: s.defaultReminderChannel,
  version: s.version,
});

export const toHoursResponse = (
  rows: { weekday: number; opensAt: string; closesAt: string }[],
  hoursVersion: number,
): ClinicHoursResponse => ({
  hoursVersion,
  weekly: rows.map((r) => ({
    weekday: r.weekday,
    opensAt: toTimeOfDay(r.opensAt),
    closesAt: toTimeOfDay(r.closesAt),
  })),
});

export const toException = (r: {
  id: string;
  date: string;
  kind: DateException["kind"];
  opensAt: string | null;
  closesAt: string | null;
  note: string | null;
}): DateException => ({
  id: r.id,
  date: r.date,
  kind: r.kind,
  ...(r.opensAt ? { opensAt: toTimeOfDay(r.opensAt) } : {}),
  ...(r.closesAt ? { closesAt: toTimeOfDay(r.closesAt) } : {}),
  ...(r.note ? { note: r.note } : {}),
});
