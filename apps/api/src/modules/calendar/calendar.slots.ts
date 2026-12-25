import type { AttentionReason, NoSlotsReason } from "@oneswasth/shared";

/** The time arithmetic of a doctor's day. Pure: times are minutes since midnight at the clinic. */

export type Range = { from: number; to: number };

/** What applies to one doctor on one clinic day. */
export type DoctorDay = {
  /** When the clinic is open; empty on a closed day. */
  clinicHours: readonly Range[];
  /** When the doctor works by their schedule, or by the exception that replaces it that day. */
  workingHours: readonly Range[];
  slotMinutes: number;
  isDoctorActive: boolean;
  isOnLeave: boolean;
  /** Marked Absent. Counts today only. */
  isAbsent: boolean;
};

/** A booked time. */
export type Booking = { startMinute: number; slotMinutes: number };

/** Sorted, with stretches that touch or overlap joined: 9–11 and 11–13 is one 9–13. */
function joined(ranges: readonly Range[]): Range[] {
  const result: Range[] = [];
  for (const range of [...ranges].sort((a, b) => a.from - b.from)) {
    const last = result.at(-1);
    if (last && range.from <= last.to) {
      last.to = Math.max(last.to, range.to);
    } else {
      result.push({ ...range });
    }
  }
  return result;
}

/** When a patient can be booked: the doctor works and the clinic is open. */
export function openStretches(day: DoctorDay): Range[] {
  const working = joined(day.workingHours);
  return joined(day.clinicHours).flatMap((open) =>
    working
      .map((w) => ({ from: Math.max(open.from, w.from), to: Math.min(open.to, w.to) }))
      .filter((r) => r.from < r.to),
  );
}

/** A slot every `slotMinutes` from the start of each stretch; it has to fit in it whole. */
export function slotStarts(stretches: readonly Range[], slotMinutes: number): number[] {
  return stretches.flatMap(({ from, to }) =>
    Array.from({ length: Math.floor((to - from) / slotMinutes) }, (_, i) => from + i * slotMinutes),
  );
}

export const overlaps = (a: Booking, b: Booking): boolean =>
  a.startMinute < b.startMinute + b.slotMinutes && b.startMinute < a.startMinute + a.slotMinutes;

/** The day's slots that no booking touches. Bookings can have other lengths than the slots. */
export function freeSlotStarts(day: DoctorDay, taken: readonly Booking[]): number[] {
  const { slotMinutes } = day;
  return slotStarts(openStretches(day), slotMinutes).filter(
    (startMinute) => !taken.some((booking) => overlaps(booking, { startMinute, slotMinutes })),
  );
}

/** Whether a booking still fits the day, and if not why: the first reason that applies. */
export function misfitOf(day: DoctorDay, booking: Booking): AttentionReason | null {
  if (!day.isDoctorActive) {
    return "doctor_inactive";
  }
  if (day.clinicHours.length === 0) {
    return "clinic_closed";
  }
  if (day.isOnLeave) {
    return "doctor_on_leave";
  }
  if (day.isAbsent) {
    return "doctor_absent";
  }
  const end = booking.startMinute + booking.slotMinutes;
  const fits = openStretches(day).some((r) => r.from <= booking.startMinute && end <= r.to);
  return fits ? null : "outside_schedule";
}

/** Why a day without a free slot has none. */
export function noSlotsReason(day: DoctorDay): NoSlotsReason {
  if (day.clinicHours.length === 0) {
    return "clinic_closed";
  }
  if (!day.isDoctorActive || slotStarts(openStretches(day), day.slotMinutes).length === 0) {
    return "doctor_off";
  }
  return day.isAbsent ? "doctor_absent" : "full";
}

type Flag = { attentionReason: AttentionReason | null; keptReason: AttentionReason | null };

/**
 * The flag of an appointment after a change. What reception decided to keep is not flagged again
 * for the same reason, until the appointment has fitted in between.
 */
export function flagAfter(before: Flag, misfit: AttentionReason | null): Flag {
  if (misfit === null) {
    return { attentionReason: null, keptReason: null };
  }
  const { keptReason } = before;
  return { attentionReason: misfit === keptReason ? null : misfit, keptReason };
}
