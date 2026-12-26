import { z } from "zod";
import { Instant, NOT_EMPTY, text, Version } from "../contract";
import { DOCUMENT_MAX_BYTES, DocumentMimeType, DocumentType } from "../domain/document";
import { ClinicDate } from "../domain/schedule";
import { DOCUMENT_TITLE_MAX, REASON_MAX } from "../limits";
import { CursorQuery, cursorPage } from "../pagination";

/** Health data, like the reason of an error: never in audit rows, logs or live updates. */
const Title = text(DOCUMENT_TITLE_MAX);

/** One stored file. A replacement is a new file; the earlier ones are kept. */
export const DocumentFile = z.object({
  id: z.uuid(),
  /** 1 is the original. */
  versionNumber: z.number().int().min(1),
  mimeType: DocumentMimeType,
  sizeBytes: z.number().int().min(1),
  uploadedAt: Instant,
  uploadedBy: z.string(),
});
export type DocumentFile = z.infer<typeof DocumentFile>;

export const Document = z.object({
  id: z.uuid(),
  patientId: z.uuid(),
  type: DocumentType,
  /** Without one, screens show the type. */
  title: z.string().optional(),
  /** The date on the document; missing when it is not known. */
  documentDate: ClinicDate.optional(),
  visit: z
    .object({ id: z.uuid(), visitNumber: z.number().int(), clinicDate: ClinicDate })
    .optional(),
  /** The current file. */
  file: DocumentFile,
  /** When the first file was uploaded. It never changes. */
  uploadedAt: Instant,
  /** Set while it is marked as entered in error; it cannot be opened then. */
  error: z.object({ at: Instant, by: z.string(), reason: z.string() }).optional(),
  version: Version,
});
export type Document = z.infer<typeof Document>;

export const DocumentEventKind = z.enum(["corrected", "replaced", "marked_error", "restored"]);
export type DocumentEventKind = z.infer<typeof DocumentEventKind>;

/** What a correction touched, before or after it. A missing field had no value. */
const DocumentFacts = z.object({
  type: DocumentType,
  title: z.string().optional(),
  documentDate: ClinicDate.optional(),
  visitNumber: z.number().int().optional(),
});

export const DocumentEvent = z.object({
  id: z.uuid(),
  kind: DocumentEventKind,
  at: Instant,
  actorName: z.string(),
  /** Of a correction. */
  from: DocumentFacts.optional(),
  to: DocumentFacts.optional(),
  /** Why it was marked as an error. */
  reason: z.string().optional(),
});
export type DocumentEvent = z.infer<typeof DocumentEvent>;

/** `files` newest first, `events` oldest first. */
export const DocumentDetail = Document.extend({
  files: z.array(DocumentFile),
  events: z.array(DocumentEvent),
});
export type DocumentDetail = z.infer<typeof DocumentDetail>;

export const PatientDocumentListQuery = CursorQuery.extend({
  visitId: z.uuid().optional(),
  /** `only`: the ones entered in error, instead of the normal list. */
  errors: z.enum(["only"]).optional(),
});
export type PatientDocumentListQuery = z.infer<typeof PatientDocumentListQuery>;

/** Newest first by the document's date, or by its upload day when that is not known. */
export const PatientDocumentListResponse = cursorPage(Document).extend({
  /** How many this patient (or visit) has, without those entered in error. */
  count: z.number().int().min(0),
  errorCount: z.number().int().min(0),
});
export type PatientDocumentListResponse = z.infer<typeof PatientDocumentListResponse>;

const SizeBytes = z.number().int().min(1).max(DOCUMENT_MAX_BYTES);

/** Step 1 of an upload: where the browser may put one file. */
export const CreateUploadUrlRequest = z.strictObject({
  patientId: z.uuid(),
  documentId: z.uuid(),
  fileId: z.uuid(),
  mimeType: DocumentMimeType,
  sizeBytes: SizeBytes,
});
export type CreateUploadUrlRequest = z.infer<typeof CreateUploadUrlRequest>;

/** The file goes there with `PUT` and exactly these headers. */
export const UploadUrlResponse = z.object({
  /** Named so that logs redact it (`log-redaction.test.ts`). */
  signedUrl: z.url(),
  headers: z.object({ "content-type": DocumentMimeType, "cache-control": z.string() }),
});
export type UploadUrlResponse = z.infer<typeof UploadUrlResponse>;

/** Step 2, once the file is stored. The API checks what is really there. */
export const CreateDocumentRequest = z.strictObject({
  id: z.uuid(),
  fileId: z.uuid(),
  patientId: z.uuid(),
  visitId: z.uuid().optional(),
  type: DocumentType,
  title: Title.optional(),
  documentDate: ClinicDate.optional(),
});
export type CreateDocumentRequest = z.infer<typeof CreateDocumentRequest>;

/** Omitted = unchanged; `null` clears (API-FIELD-1). The file and the upload date never change. */
export const CorrectDocumentRequest = z
  .strictObject({
    expectedVersion: Version,
    type: DocumentType.optional(),
    title: Title.nullable().optional(),
    documentDate: ClinicDate.nullable().optional(),
    visitId: z.uuid().nullable().optional(),
  })
  .refine(...NOT_EMPTY);
export type CorrectDocumentRequest = z.infer<typeof CorrectDocumentRequest>;

export const ReplaceDocumentFileRequest = z.strictObject({
  expectedVersion: Version,
  fileId: z.uuid(),
});
export type ReplaceDocumentFileRequest = z.infer<typeof ReplaceDocumentFileRequest>;

export const MarkDocumentErrorRequest = z.strictObject({
  expectedVersion: Version,
  reason: text(REASON_MAX),
});
export type MarkDocumentErrorRequest = z.infer<typeof MarkDocumentErrorRequest>;

export const RestoreDocumentRequest = z.strictObject({ expectedVersion: Version });
export type RestoreDocumentRequest = z.infer<typeof RestoreDocumentRequest>;

/** Without `fileId`, the current file. */
export const DocumentUrlQuery = z.object({
  fileId: z.uuid().optional(),
  download: z.enum(["true"]).optional(),
});
export type DocumentUrlQuery = z.infer<typeof DocumentUrlQuery>;

/** Anyone who has the link can open the file until `expiresAt`: never log or store it. */
export const DocumentUrlResponse = z.object({
  /** Named so that logs redact it (`log-redaction.test.ts`). */
  signedUrl: z.url(),
  mimeType: DocumentMimeType,
  expiresAt: Instant,
});
export type DocumentUrlResponse = z.infer<typeof DocumentUrlResponse>;

/** What a visit or a patient has on file, for rows that show no more than that. */
export const DocumentCounts = z.object({
  prescriptions: z.number().int().min(0),
  medicalReports: z.number().int().min(0),
  others: z.number().int().min(0),
});
export type DocumentCounts = z.infer<typeof DocumentCounts>;
