import type { ConsultationNote, PatientVisit, VisitDetail } from "@oneswasth/shared";
import { SUNITA } from "../queue/helpers";

export const VISIT: VisitDetail = {
  ...SUNITA,
  notes: [],
  canAddNote: true,
  serverTime: "2026-12-25T05:00:00.000Z",
};
export const VISIT_PATH = `/visits/${VISIT.id}`;

export const note = (entryNumber: number, body: string, id?: string): ConsultationNote => ({
  id: id ?? `00000000-0000-7000-8000-0000000003${String(entryNumber).padStart(2, "0")}`,
  entryNumber,
  doctorName: "Dr. Rajesh Kulkarni",
  body,
  createdAt: "2026-12-25T04:55:00.000Z",
});

export const historyRow = (n: number, over: Partial<PatientVisit> = {}): PatientVisit => ({
  id: `00000000-0000-7000-8000-0000000004${String(n).padStart(2, "0")}`,
  visitNumber: 1000 + n,
  type: "walk_in",
  status: "completed",
  clinicDate: "2026-11-12",
  registeredAt: "2026-11-12T05:50:00.000Z",
  doctorName: "Dr. Meera Deshmukh",
  doctorSpecialization: "General Physician",
  noteCount: 0,
  documents: { prescriptions: 0, medicalReports: 0, others: 0 },
  ...over,
});
