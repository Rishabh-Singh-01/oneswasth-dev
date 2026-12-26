import { DocumentEventKind, DocumentMimeType, DocumentType } from "@oneswasth/shared";
import { sql } from "drizzle-orm";
import {
  check,
  date,
  foreignKey,
  index,
  integer,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { app } from "./app";
import { patients } from "./patients";
import { clinics, users } from "./platform";
import { visits } from "./visits";

const tuple = <T extends string>(options: readonly T[]) => options as [T, ...T[]];
export const documentType = app.enum("document_type", tuple(DocumentType.options));
export const documentMimeType = app.enum("document_mime_type", tuple(DocumentMimeType.options));
export const documentEventKind = app.enum("document_event_kind", tuple(DocumentEventKind.options));

const ts = (name: string) => timestamp(name, { withTimezone: true });
const clinicId = () =>
  uuid("clinic_id")
    .notNull()
    .references(() => clinics.id);
const actor = (name: string) =>
  uuid(name)
    .notNull()
    .references(() => users.id);

/** A prescription, report or other paper of a patient. Its files are in `document_files`. */
export const documents = app.table(
  "documents",
  {
    id: uuid("id").primaryKey(),
    clinicId: clinicId(),
    patientId: uuid("patient_id").notNull(),
    /** Only when somebody chose it: never today's visit by default (PROJECT_SUMMARY §4.13). */
    visitId: uuid("visit_id"),
    type: documentType("type").notNull(),
    /** Health data: never in audit rows or logs. */
    title: text("title"),
    documentDate: date("document_date", { mode: "string" }),
    /** What lists are ordered by: the document's date, else the clinic day of the upload. */
    sortDate: date("sort_date", { mode: "string" }).notNull(),
    /** Set while it is marked as entered in error. */
    errorAt: ts("error_at"),
    errorBy: uuid("error_by").references(() => users.id),
    errorReason: text("error_reason"),
    version: integer("version").notNull().default(1),
    createdBy: actor("created_by"),
    updatedBy: uuid("updated_by").references(() => users.id),
    /** The upload date. It never changes. */
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "documents_patient_fkey",
      columns: [t.clinicId, t.patientId],
      foreignColumns: [patients.clinicId, patients.id],
    }),
    // With the patient in the key, a link to someone else's visit is impossible.
    foreignKey({
      name: "documents_visit_fkey",
      columns: [t.clinicId, t.visitId, t.patientId],
      foreignColumns: [visits.clinicId, visits.id, visits.patientId],
    }),
    // Target of the composite FKs of its files and events.
    unique("documents_clinic_id_id_key").on(t.clinicId, t.id),
    index("documents_patient_idx").on(t.clinicId, t.patientId, t.sortDate, t.id),
    index("documents_visit_idx").on(t.clinicId, t.visitId).where(sql`${t.visitId} is not null`),
    check(
      "documents_error_check",
      sql`(${t.errorAt} is null) = (${t.errorBy} is null)
        and (${t.errorAt} is null) = (${t.errorReason} is null)`,
    ),
    check("documents_title_check", sql`char_length(${t.title}) between 1 and 120`),
    check("documents_error_reason_check", sql`char_length(${t.errorReason}) between 1 and 200`),
  ],
);

/** Append-only: every file a document had. The highest number is the current one. */
export const documentFiles = app.table(
  "document_files",
  {
    id: uuid("id").primaryKey(),
    clinicId: clinicId(),
    documentId: uuid("document_id").notNull(),
    versionNumber: integer("version_number").notNull(),
    storagePath: text("storage_path").notNull(),
    mimeType: documentMimeType("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    uploadedBy: actor("uploaded_by"),
    uploadedAt: ts("uploaded_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "document_files_document_fkey",
      columns: [t.clinicId, t.documentId],
      foreignColumns: [documents.clinicId, documents.id],
    }),
    unique("document_files_document_id_version_number_key").on(
      t.clinicId,
      t.documentId,
      t.versionNumber,
    ),
    unique("document_files_storage_path_key").on(t.storagePath),
    check("document_files_version_number_check", sql`${t.versionNumber} >= 1`),
    check("document_files_size_bytes_check", sql`${t.sizeBytes} between 1 and 10485760`),
  ],
);

/** Append-only history of corrections, replacements and errors. */
export const documentEvents = app.table(
  "document_events",
  {
    id: uuid("id").primaryKey(),
    clinicId: clinicId(),
    documentId: uuid("document_id").notNull(),
    kind: documentEventKind("kind").notNull(),
    /** A correction keeps all four values before and after it, changed or not. */
    fromType: documentType("from_type"),
    toType: documentType("to_type"),
    fromTitle: text("from_title"),
    toTitle: text("to_title"),
    fromDate: date("from_date", { mode: "string" }),
    toDate: date("to_date", { mode: "string" }),
    fromVisitId: uuid("from_visit_id"),
    toVisitId: uuid("to_visit_id"),
    /** Why it was marked as an error. */
    reason: text("reason"),
    actorId: actor("actor_id"),
    at: ts("at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "document_events_document_fkey",
      columns: [t.clinicId, t.documentId],
      foreignColumns: [documents.clinicId, documents.id],
    }),
    foreignKey({
      name: "document_events_from_visit_fkey",
      columns: [t.clinicId, t.fromVisitId],
      foreignColumns: [visits.clinicId, visits.id],
    }),
    foreignKey({
      name: "document_events_to_visit_fkey",
      columns: [t.clinicId, t.toVisitId],
      foreignColumns: [visits.clinicId, visits.id],
    }),
    index("document_events_document_idx").on(t.clinicId, t.documentId, t.id),
    check(
      "document_events_kind_check",
      sql`(${t.kind} = 'corrected') = (${t.fromType} is not null and ${t.toType} is not null)
        and (${t.kind} = 'marked_error') = (${t.reason} is not null)`,
    ),
  ],
);
