import type { FollowUp, FollowUpCounts, FollowUpListResponse } from "@oneswasth/shared";
import { RAMESH } from "../patients/helpers";
import { KULKARNI, SUNITA } from "../queue/helpers";

const id = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, "0")}`;
export const TODAY = "2026-12-25";

/** Of Ramesh Patil, due today, with Dr. Kulkarni, planned in VIS-1988. */
export const followUp = (n: number, over: Partial<FollowUp> = {}): FollowUp => ({
  id: id(1300 + n),
  status: "active",
  dueDate: TODAY,
  dueState: "due_today",
  instructions: "BP and fasting sugar review",
  reminderChannel: "whatsapp",
  patient: {
    id: RAMESH.id,
    patientNumber: RAMESH.patientNumber,
    fullName: RAMESH.fullName,
    mobileE164: "+919823044120",
  },
  assignedDoctorId: KULKARNI,
  assignedDoctorName: "Dr. Rajesh Kulkarni",
  sourceVisit: { id: id(1400 + n), visitNumber: 1988, clinicDate: "2026-11-12" },
  completedByVisit: false,
  createdAt: "2026-11-12T06:00:00.000Z",
  version: 2,
  ...over,
});

const of = (n: number, fullName: string): Pick<FollowUp, "patient"> => ({
  patient: { id: id(1500 + n), patientNumber: 1500 + n, fullName },
});

export const REVIEW = followUp(1);
export const COUGH = followUp(2, {
  ...of(2, "Vikram Joshi"),
  dueDate: "2026-12-23",
  dueState: "overdue",
  instructions: "Post-viral cough check",
  reminderChannel: "phone",
  assignedDoctorId: undefined,
  assignedDoctorName: undefined,
});
export const HERE = followUp(3, {
  ...of(3, "Kavita Shinde"),
  resultingVisit: { id: SUNITA.id, visitNumber: 2050, status: "waiting", clinicDate: TODAY },
});
export const BOOKED = followUp(4, {
  ...of(4, "Lata Iyer"),
  appointment: { id: id(1600), status: "scheduled", startsAt: "2026-12-26T05:00:00.000Z" },
});
export const DONE = followUp(5, {
  status: "completed",
  dueState: undefined,
  completedByVisit: true,
  completedAt: "2026-12-24T06:00:00.000Z",
  resultingVisit: {
    id: id(1700),
    visitNumber: 2033,
    status: "completed",
    clinicDate: "2026-12-24",
  },
});
export const CANCELLED = followUp(6, {
  status: "cancelled",
  dueState: undefined,
  cancelledAt: "2026-12-24T06:00:00.000Z",
  cancelReason: "Moved away",
});

export const list = (
  items: FollowUp[],
  counts: Partial<FollowUpCounts> = {},
): FollowUpListResponse => ({
  items,
  clinicDate: TODAY,
  counts: { overdue: 1, dueToday: 3, upcoming: 5, nextSevenDays: 2, callsToMake: 1, ...counts },
});
