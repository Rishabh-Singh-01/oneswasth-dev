import type { AppointmentPeriod } from "@oneswasth/shared";
import { dayKeys } from "../../lib/query-keys";

export const appointmentKeys = {
  all: dayKeys.appointments,
  /** One clinic day; without a date, today. */
  day: (date: string | undefined) => [...appointmentKeys.all, "day", date ?? "today"] as const,
  attention: () => [...appointmentKeys.all, "attention"] as const,
  /** The signed-in doctor's own. */
  mine: (when: AppointmentPeriod) => [...appointmentKeys.all, "mine", when] as const,
  slots: (doctorId: string, date: string) =>
    [...appointmentKeys.all, "slots", doctorId, date] as const,
};
