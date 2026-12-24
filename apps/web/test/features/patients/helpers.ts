import type { PatientDetail, PatientMatch, PatientSummary } from "@oneswasth/shared";
import type { me } from "../auth/helpers";

type Profile = Parameters<typeof me>[0];
export const RECEPTION: Profile = { roles: ["receptionist"], access: "active" };
export const DOCTOR: Profile = { roles: ["doctor"], access: "active" };

const idOf = (n: number) => `00000000-0000-7000-8000-0000000001${String(n).padStart(2, "0")}`;

export const patient = (n: number, over: Partial<PatientSummary> = {}): PatientSummary => ({
  id: idOf(n),
  patientNumber: 1000 + n,
  fullName: `Patient ${n}`,
  registeredAt: "2026-12-20T06:00:00.000Z",
  ...over,
});

export const RAMESH = patient(42, {
  fullName: "Ramesh Patil",
  ageYears: 54,
  gender: "male",
  mobileE164: "+919823044120",
});
/** Only a similar name: a hint. */
export const MATCH: PatientMatch = { ...RAMESH, reasons: ["name"], likelySame: false };
/** The same mobile too: probably the same person. */
export const LIKELY: PatientMatch = { ...MATCH, reasons: ["mobile", "name"], likelySame: true };

export const CORRECTION = {
  id: "00000000-0000-7000-8000-0000000002c1",
  patientId: RAMESH.id,
  note: "Age should be 45",
  status: "open" as const,
  suggestedBy: "Dr Asha Rao",
  suggestedAt: "2026-12-21T06:00:00.000Z",
};

export const DETAIL: PatientDetail = {
  ...RAMESH,
  registeredBy: "Priya Nair",
  additionalContact: "Kothrud, Pune",
  openCorrections: [],
  version: 3,
};
