import type {
  DoctorQueue,
  ExpectedAppointment,
  MyQueueResponse,
  QueueBoard,
  QueueVisit,
} from "@oneswasth/shared";
import { MY_QUEUE, QUEUE_BOARD } from "../../msw/empty-queue";

export const RECEPTION = { roles: ["receptionist"] as ["receptionist"] };
export const DOCTOR = { roles: ["doctor"] as ["doctor"] };

const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, "0")}`;
export const KULKARNI = id(901);
export const MEERA = id(902);

/** The board's clock is 10:30 am in India. */
export const visit = (n: number, fullName: string, over: Partial<QueueVisit> = {}): QueueVisit => ({
  id: id(n),
  visitNumber: 1000 + n,
  type: "walk_in",
  status: "waiting",
  clinicDate: "2026-12-25",
  patient: { id: id(500 + n), patientNumber: 1000 + n, fullName, ageYears: 40, gender: "female" },
  doctorId: KULKARNI,
  doctorName: "Dr. Rajesh Kulkarni",
  registeredAt: "2026-12-25T04:45:00.000Z",
  waitingAt: "2026-12-25T04:45:00.000Z",
  version: 1,
  ...over,
});

export const SUNITA = visit(1, "Sunita Deshmukh", {
  status: "consulting",
  consultingAt: "2026-12-25T04:50:00.000Z",
  reason: "Fever for 3 days",
});
export const ANJALI = visit(2, "Anjali Deshpande", { waitingAt: "2026-12-25T04:20:00.000Z" });
export const MOHAN = visit(3, "Mohan Verma");
export const KAVITA = visit(4, "Kavita Rao");

export const doctor = (over: Partial<DoctorQueue> = {}): DoctorQueue => ({
  doctorId: KULKARNI,
  fullName: "Dr. Rajesh Kulkarni",
  specialization: "General Physician",
  room: "Room 1",
  isActive: true,
  availability: { doctorId: over.doctorId ?? KULKARNI, status: "available" },
  waiting: [],
  completedCount: 0,
  ...over,
});

export const board = (over: Partial<QueueBoard> = {}): QueueBoard => ({
  ...QUEUE_BOARD,
  doctors: [
    doctor({ consulting: SUNITA, waiting: [ANJALI, MOHAN, KAVITA] }),
    doctor({ doctorId: MEERA, fullName: "Dr. Meera Deshmukh" }),
  ],
  ...over,
});

export const myQueue = (over: Partial<DoctorQueue> = {}): MyQueueResponse => ({
  ...MY_QUEUE,
  queue: doctor(over),
});

export const CLOSURE = {
  id: id(800),
  clinicDate: "2026-12-25",
  closedAt: "2026-12-25T04:55:00.000Z",
  closedBy: "Priya Nair",
};

/** An appointment at 10:45 am that has not arrived. */
export const expected = (over: Partial<ExpectedAppointment> = {}): ExpectedAppointment => ({
  id: id(701),
  patientId: id(601),
  doctorId: MEERA,
  doctorName: "Dr. Meera Deshmukh",
  startsAt: "2026-12-25T05:15:00.000Z",
  version: 3,
  ...over,
});
