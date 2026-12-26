import type { CorrectDocumentRequest, Document, DocumentType } from "@oneswasth/shared";

type VisitChoice = {
  id: string;
  visitNumber: number;
  clinicDate: string;
  doctorName?: string | undefined;
};
/** What the forms need to know; undefined while it loads. */
export type DocumentOptions = { today: string; visits: readonly VisitChoice[] };

/** Empty strings: not given. */
export type DocumentDraft = {
  type: DocumentType | "";
  title: string;
  documentDate: string;
  visitId: string;
};

export const isDateValid = (date: string, today: string): boolean => !date || date <= today;

export const isDraftValid = (
  draft: DocumentDraft,
  today: string,
): draft is DocumentDraft & { type: DocumentType } =>
  draft.type !== "" && isDateValid(draft.documentDate, today);

export const draftOf = (document: Document): DocumentDraft => ({
  type: document.type,
  title: document.title ?? "",
  documentDate: document.documentDate ?? "",
  visitId: document.visit?.id ?? "",
});

/** Only what was changed; undefined when nothing was. */
export function correctionOf(
  document: Document,
  draft: DocumentDraft & { type: DocumentType },
): CorrectDocumentRequest | undefined {
  const before = draftOf(document);
  const title = draft.title.trim();
  const changes = {
    ...(draft.type === before.type ? {} : { type: draft.type }),
    ...(title === before.title ? {} : { title: title || null }),
    ...(draft.documentDate === before.documentDate
      ? {}
      : { documentDate: draft.documentDate || null }),
    ...(draft.visitId === before.visitId ? {} : { visitId: draft.visitId || null }),
  };
  return Object.keys(changes).length > 0
    ? { expectedVersion: document.version, ...changes }
    : undefined;
}
