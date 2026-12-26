import type {
  Appointment,
  AppointmentDayResponse,
  MyAppointmentsResponse,
  QueueBoard,
} from "@oneswasth/shared";
import { RAMESH } from "../patients/helpers";
import { board, doctor, KULKARNI, MEERA } from "../queue/helpers";

const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, "0")}`;
export const TODAY = "2026-12-25";

/** The clinic's clock is 10:30 am in India. */
const NOW = "2026-12-25T05:00:00.000Z";
/** An instant of a day from the clinic's wall clock (India: +05:30). */
export const at = (time: string, date = TODAY): string =>
  new Date(`${date}T${time}:00+05:30`).toISOString();

export const appointment = (
  n: number,
  fullName: string,
  over: Partial<Appointment> = {},
): Appointment => ({
  id: id(700 + n),
  status: "scheduled",
  startsAt: at("11:15"),
  slotMinutes: 15,
  clinicDate: TODAY,
  patient: { id: id(600 + n), patientNumber: 2000 + n, fullName, mobileE164: "+919765088219" },
  doctorId: KULKARNI,
  doctorName: "Dr. Rajesh Kulkarni",
  version: 1,
  ...over,
});

export const SNEHAL = appointment(1, "Snehal Joshi", { reason: "Migraine follow-up" });
export const PRAKASH = appointment(2, "Prakash Gokhale", {
  startsAt: at("09:45"),
  doctorId: MEERA,
  doctorName: "Dr. Meera Deshmukh",
});
export const ANITA = appointment(3, "Anita Patwardhan", {
  status: "arrived",
  startsAt: at("10:15"),
  arrivedAt: at("10:09"),
  visit: { id: id(803), status: "registered", version: 1 },
  version: 2,
});

export const day = (
  items: Appointment[],
  over: Partial<AppointmentDayResponse> = {},
): AppointmentDayResponse => ({
  date: TODAY,
  clinicDate: TODAY,
  serverTime: NOW,
  items,
  attentionCount: 0,
  ...over,
});

export const mine = (
  items: Appointment[],
  over: Partial<MyAppointmentsResponse> = {},
): MyAppointmentsResponse => ({
  items,
  clinicDate: TODAY,
  todayCount: items.length,
  upcomingCount: 0,
  flaggedCount: 0,
  ...over,
});

/** Nobody waits; both doctors are there. */
export const quietBoard = (over: Partial<QueueBoard> = {}): QueueBoard =>
  board({
    doctors: [doctor(), doctor({ doctorId: MEERA, fullName: "Dr. Meera Deshmukh" })],
    ...over,
  });

export const RAMESH_BOOKED = appointment(4, RAMESH.fullName, {
  patient: { id: RAMESH.id, patientNumber: RAMESH.patientNumber, fullName: RAMESH.fullName },
  startsAt: at("11:45"),
});
