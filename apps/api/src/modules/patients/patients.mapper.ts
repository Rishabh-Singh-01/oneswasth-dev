import {
  type AgeFacts,
  ageOn,
  type Gender,
  type PatientCorrection,
  type PatientSummary,
} from "@oneswasth/shared";

type SummaryRow = AgeFacts & {
  id: string;
  patientNumber: number;
  fullName: string;
  gender: Gender | null;
  mobileE164: string | null;
  createdAt: Date;
};

/** A patient row as the API shows it, with the age worked out for `today` (the clinic's date). */
export function toPatientSummary(p: SummaryRow, today: string): PatientSummary {
  const age = ageOn(p, today);
  return {
    id: p.id,
    patientNumber: p.patientNumber,
    fullName: p.fullName,
    ...(age === null ? {} : { ageYears: age }),
    ...(p.gender ? { gender: p.gender } : {}),
    ...(p.mobileE164 ? { mobileE164: p.mobileE164 } : {}),
    registeredAt: p.createdAt.toISOString(),
  };
}

type CorrectionRow = Omit<PatientCorrection, "suggestedAt"> & { createdAt: Date };

export const toCorrection = (c: CorrectionRow): PatientCorrection => ({
  id: c.id,
  patientId: c.patientId,
  note: c.note,
  status: c.status,
  suggestedBy: c.suggestedBy,
  suggestedAt: c.createdAt.toISOString(),
});
