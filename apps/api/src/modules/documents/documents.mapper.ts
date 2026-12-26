import type { Document, DocumentEvent, DocumentFile } from "@oneswasth/shared";
import type { DocumentRecord, EventRow, FileRow } from "./documents.repo";

export const toDocumentFile = (f: FileRow): DocumentFile => ({
  id: f.id,
  versionNumber: f.versionNumber,
  mimeType: f.mimeType,
  sizeBytes: f.sizeBytes,
  uploadedAt: f.uploadedAt.toISOString(),
  uploadedBy: f.uploadedBy,
});

export const toDocument = (d: DocumentRecord, file: FileRow): Document => ({
  id: d.id,
  patientId: d.patientId,
  type: d.type,
  ...(d.title ? { title: d.title } : {}),
  ...(d.documentDate ? { documentDate: d.documentDate } : {}),
  ...(d.visit ? { visit: d.visit } : {}),
  file: toDocumentFile(file),
  uploadedAt: d.createdAt.toISOString(),
  ...(d.errorAt && d.errorBy && d.errorReason
    ? { error: { at: d.errorAt.toISOString(), by: d.errorBy, reason: d.errorReason } }
    : {}),
  version: d.version,
});

type Side = {
  type: Document["type"] | null;
  title: string | null;
  date: string | null;
  visitNumber: number | null;
};

const factsOf = ({ type, title, date, visitNumber }: Side) =>
  type && {
    type,
    ...(title ? { title } : {}),
    ...(date ? { documentDate: date } : {}),
    ...(visitNumber ? { visitNumber } : {}),
  };

export function toDocumentEvent(e: EventRow): DocumentEvent {
  const from = factsOf({
    type: e.fromType,
    title: e.fromTitle,
    date: e.fromDate,
    visitNumber: e.fromVisitNumber,
  });
  const to = factsOf({
    type: e.toType,
    title: e.toTitle,
    date: e.toDate,
    visitNumber: e.toVisitNumber,
  });
  return {
    id: e.id,
    kind: e.kind,
    at: e.at.toISOString(),
    actorName: e.actorName,
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(e.reason ? { reason: e.reason } : {}),
  };
}
