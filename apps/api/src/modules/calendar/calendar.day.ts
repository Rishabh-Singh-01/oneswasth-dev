import { BOOKING_HORIZON_DAYS, type DoctorSlotsResponse, minutesOf } from "@oneswasth/shared";
import type { Tx } from "../../db/with-clinic-tx";
import { AppError } from "../../lib/errors";
import { foundOr404 } from "../../lib/rows";
import { selectTaken } from "./calendar.repo";
import * as rules from "./calendar.rules.repo";
import {
  type DoctorDay,
  freeSlotStarts,
  misfitOf,
  noSlotsReason,
  overlaps,
  type Range,
} from "./calendar.slots";

const MS_PER_DAY = 86_400_000;

/** `2026-12-26` and 180 → the calendar day 180 days later. */
const addDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * MS_PER_DAY).toISOString().slice(0, 10);

/** ISO weekday of a calendar day: Monday = 1 … Sunday = 7. */
const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay() || 7;

type Times = { startsAt: string | null; endsAt: string | null };

/** No times means none at all: a closed day, or a day of leave. */
const rangesOf = (rows: readonly Times[]): Range[] =>
  rows.flatMap(({ startsAt, endsAt }) =>
    startsAt && endsAt ? [{ from: minutesOf(startsAt), to: minutesOf(endsAt) }] : [],
  );

/** Everything that decides which times of a doctor can be booked, for the doctors in scope. */
export async function loadRules(tx: Tx, clinicId: string, scope: rules.RuleScope) {
  const [hours, holidays, blocks, exceptions, doctors] = await Promise.all([
    rules.selectClinicHours(tx, clinicId),
    rules.selectClinicExceptions(tx, clinicId, scope.today),
    rules.selectScheduleBlocks(tx, clinicId, scope),
    rules.selectDoctorExceptions(tx, clinicId, scope),
    rules.selectDoctorFacts(tx, clinicId, scope),
  ]);
  return { today: scope.today, hours, holidays, blocks, exceptions, doctors };
}

type Rules = Awaited<ReturnType<typeof loadRules>>;

/** The rules applied to one doctor and day; `undefined` for a doctor who is not in them. */
export function doctorDayOf(r: Rules, doctorId: string, date: string): DoctorDay | undefined {
  const doctor = r.doctors.find((d) => d.id === doctorId);
  if (!doctor) {
    return undefined;
  }
  const weekday = weekdayOf(date);
  const holiday = r.holidays.find((h) => h.date === date);
  const exception = r.exceptions.find((e) => e.doctorId === doctorId && e.date === date);
  return {
    clinicHours: rangesOf(holiday ? [holiday] : r.hours.filter((h) => h.weekday === weekday)),
    workingHours: rangesOf(
      exception
        ? [exception]
        : r.blocks.filter((b) => b.doctorId === doctorId && b.weekday === weekday),
    ),
    slotMinutes: doctor.slotMinutes,
    isDoctorActive: doctor.isActive,
    isOnLeave: exception !== undefined && exception.startsAt === null,
    isAbsent: doctor.isAbsentToday && date === r.today,
  };
}

type DayOfDoctor = { doctorId: string; date: string; today: string };

const loadDoctorDay = async (tx: Tx, clinicId: string, { doctorId, date, today }: DayOfDoctor) =>
  foundOr404(doctorDayOf(await loadRules(tx, clinicId, { today, doctorId }), doctorId, date));

/** Bookings reach from today to the horizon. */
function assertBookable(date: string, today: string): void {
  if (date < today || date > addDays(today, BOOKING_HORIZON_DAYS)) {
    throw new AppError("validation_failed", {
      detail: `The date must be from today to ${BOOKING_HORIZON_DAYS} days ahead`,
    });
  }
}

/** The slots of a doctor's day that can be booked now, or why there are none. */
export async function listFreeSlots(
  tx: Tx,
  clinicId: string,
  of: DayOfDoctor,
): Promise<DoctorSlotsResponse> {
  assertBookable(of.date, of.today);
  const [day, taken] = await Promise.all([
    loadDoctorDay(tx, clinicId, of),
    selectTaken(tx, clinicId, of),
  ]);
  const { date } = of;
  const { slotMinutes } = day;
  const isBookable = day.isDoctorActive && !day.isAbsent;
  const starts = isBookable ? freeSlotStarts(day, taken) : [];
  const slots =
    starts.length > 0 ? await rules.selectComingInstants(tx, clinicId, date, starts) : [];
  return { date, slotMinutes, slots, ...(slots.length > 0 ? {} : { reason: noSlotsReason(day) }) };
}

/** Whether a time has come, by the database's clock. */
export const hasStarted = async (tx: Tx, clinicId: string, at: Date): Promise<boolean> =>
  foundOr404(await rules.selectLocalTime(tx, clinicId, at)).hasStarted;

type WantedSlot = {
  doctorId: string;
  startsAt: Date;
  today: string;
  /** The appointment being moved: its own time does not stand in its way. */
  exceptId?: string;
};

/** The day and length of a free slot; refuses any other time. Call after `lockForBooking`. */
export async function takeSlot(tx: Tx, clinicId: string, wanted: WantedSlot) {
  const { doctorId, today, exceptId } = wanted;
  const at = foundOr404(await rules.selectLocalTime(tx, clinicId, wanted.startsAt));
  if (at.hasStarted) {
    throw new AppError("slot_unavailable", { detail: "The time has passed" });
  }
  assertBookable(at.date, today);
  const [day, taken] = await Promise.all([
    loadDoctorDay(tx, clinicId, { doctorId, date: at.date, today }),
    selectTaken(tx, clinicId, { doctorId, date: at.date, exceptId }),
  ]);
  if (!day.isDoctorActive || day.isAbsent) {
    throw new AppError("doctor_unavailable");
  }
  if (!freeSlotStarts(day, taken).includes(at.minute)) {
    throw new AppError("slot_unavailable", { detail: "Not a free slot of the doctor" });
  }
  return { clinicDate: at.date, slotMinutes: day.slotMinutes };
}

type Placed = {
  id: string;
  doctorId: string;
  startsAt: Date;
  slotMinutes: number;
  clinicDate: string;
};

/**
 * For an appointment that comes back at its old time: refuses when someone else has it now, and
 * returns why it no longer fits, if it does not. Call after `lockForBooking`.
 */
export async function reclaimSlot(tx: Tx, clinicId: string, placed: Placed, today: string) {
  const { doctorId, clinicDate: date, slotMinutes } = placed;
  const [at, day, taken] = await Promise.all([
    rules.selectLocalTime(tx, clinicId, placed.startsAt).then(foundOr404),
    loadDoctorDay(tx, clinicId, { doctorId, date, today }),
    selectTaken(tx, clinicId, { doctorId, date, exceptId: placed.id }),
  ]);
  const own = { startMinute: at.minute, slotMinutes };
  if (taken.some((booking) => overlaps(booking, own))) {
    throw new AppError("slot_unavailable", { detail: "The time was given to someone else" });
  }
  return at.hasStarted ? null : misfitOf(day, own);
}
