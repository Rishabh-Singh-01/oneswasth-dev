import type {
  ConsultationNote,
  DocumentCounts,
  LastVisit,
  NextFollowUp,
  PatientVisit,
} from "@oneswasth/shared";
import type { HistoryRow, LastVisitRow, NoteRow, NoteSummaryRow } from "./visits.repo";

export const toNote = (n: NoteRow): ConsultationNote => ({
  id: n.id,
  entryNumber: n.entryNumber,
  doctorName: n.doctorName,
  body: n.body,
  createdAt: n.createdAt.toISOString(),
});

/** `showsClinical`: the reason and the note's text are for doctors; reception opens the visit. */
export function toPatientVisit(
  v: HistoryRow,
  records: {
    notes: NoteSummaryRow | undefined;
    documents: DocumentCounts;
    followUp: NextFollowUp | undefined;
  },
  { showsClinical }: { showsClinical: boolean },
): PatientVisit {
  const { notes, documents, followUp } = records;
  const clinical = {
    ...(v.reason ? { reason: v.reason } : {}),
    ...(notes?.preview ? { notePreview: notes.preview } : {}),
  };
  return {
    id: v.id,
    visitNumber: v.visitNumber,
    type: v.type,
    status: v.status,
    clinicDate: v.clinicDate,
    registeredAt: v.registeredAt.toISOString(),
    ...(v.doctorId ? { doctorId: v.doctorId } : {}),
    ...(v.doctorName ? { doctorName: v.doctorName } : {}),
    ...(v.doctorSpecialization ? { doctorSpecialization: v.doctorSpecialization } : {}),
    noteCount: notes?.count ?? 0,
    documents,
    ...(followUp ? { followUp } : {}),
    ...(showsClinical ? clinical : {}),
  };
}

export const toLastVisit = (v: LastVisitRow): LastVisit => ({
  visitId: v.visitId,
  clinicDate: v.clinicDate,
  ...(v.doctorName ? { doctorName: v.doctorName } : {}),
});
