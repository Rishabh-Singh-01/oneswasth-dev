export type PatientDocumentFilter = { visitId?: string; errors?: "only" };

export const documentKeys = {
  all: ["documents"] as const,
  ofPatient: (patientId: string, filter: PatientDocumentFilter) =>
    [...documentKeys.all, "patient", patientId, filter] as const,
  detail: (documentId: string) => [...documentKeys.all, "detail", documentId] as const,
  /**
   * The file itself. Not under `all`: a file never changes, and each read of it is written to the
   * audit log, so a live update must not read it again.
   */
  file: (documentId: string, fileId: string) => ["document-file", documentId, fileId] as const,
};
