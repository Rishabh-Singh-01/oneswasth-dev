import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, or, type SQL, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { clinics, documentEvents, documentFiles, documents, users, visits } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { firstRow } from "../../lib/rows";

const fromVisits = alias(visits, "from_visits");
const toVisits = alias(visits, "to_visits");

export type DocumentRow = typeof documents.$inferSelect;

const selectDocuments = (tx: Tx, clinicId: string, where: SQL | undefined) =>
  tx
    .select({
      id: documents.id,
      patientId: documents.patientId,
      type: documents.type,
      title: documents.title,
      documentDate: documents.documentDate,
      sortDate: documents.sortDate,
      visit: { id: visits.id, visitNumber: visits.visitNumber, clinicDate: visits.clinicDate },
      errorAt: documents.errorAt,
      errorBy: users.fullName,
      errorReason: documents.errorReason,
      createdAt: documents.createdAt,
      version: documents.version,
    })
    .from(documents)
    .leftJoin(
      visits,
      and(eq(visits.clinicId, documents.clinicId), eq(visits.id, documents.visitId)),
    )
    .leftJoin(users, eq(users.id, documents.errorBy))
    .where(and(eq(documents.clinicId, clinicId), where))
    .$dynamic();

export type DocumentRecord = Awaited<ReturnType<typeof selectDocuments>>[number];

export const selectDocumentView = (tx: Tx, clinicId: string, id: string) =>
  selectDocuments(tx, clinicId, eq(documents.id, id)).then(firstRow);

type OfPatient = { patientId: string; visitId: string | undefined };

const ofPatient = ({ patientId, visitId }: OfPatient) =>
  and(eq(documents.patientId, patientId), visitId ? eq(documents.visitId, visitId) : undefined);

type Page = OfPatient & {
  inError: boolean;
  before: { sortKey: string; id: string } | undefined;
  limit: number;
};

/** Newest first by the document's date, or its upload day when that is not known. */
export const selectOfPatient = (tx: Tx, clinicId: string, page: Page) => {
  const { inError, before, limit } = page;
  return selectDocuments(
    tx,
    clinicId,
    and(
      ofPatient(page),
      inError ? isNotNull(documents.errorAt) : isNull(documents.errorAt),
      before &&
        or(
          lt(documents.sortDate, before.sortKey),
          and(eq(documents.sortDate, before.sortKey), lt(documents.id, before.id)),
        ),
    ),
  )
    .orderBy(desc(documents.sortDate), desc(documents.id))
    .limit(limit);
};

export const countOfPatient = (tx: Tx, clinicId: string, of: OfPatient) =>
  tx
    .select({
      count: sql<number>`(count(*) filter (where ${documents.errorAt} is null))::int`,
      errorCount: sql<number>`(count(*) filter (where ${documents.errorAt} is not null))::int`,
    })
    .from(documents)
    .where(and(eq(documents.clinicId, clinicId), ofPatient(of)))
    .then((rows) => rows[0] ?? { count: 0, errorCount: 0 });

const fileColumns = {
  id: documentFiles.id,
  documentId: documentFiles.documentId,
  versionNumber: documentFiles.versionNumber,
  storagePath: documentFiles.storagePath,
  mimeType: documentFiles.mimeType,
  sizeBytes: documentFiles.sizeBytes,
  uploadedAt: documentFiles.uploadedAt,
  uploadedBy: users.fullName,
};

/** The current file of each document. */
export const selectCurrentFiles = (tx: Tx, clinicId: string, documentIds: string[]) =>
  tx
    .selectDistinctOn([documentFiles.documentId], fileColumns)
    .from(documentFiles)
    .innerJoin(users, eq(users.id, documentFiles.uploadedBy))
    .where(
      and(eq(documentFiles.clinicId, clinicId), inArray(documentFiles.documentId, documentIds)),
    )
    .orderBy(asc(documentFiles.documentId), desc(documentFiles.versionNumber));

export type FileRow = Awaited<ReturnType<typeof selectCurrentFiles>>[number];

/** Newest version first. */
export const selectFiles = (tx: Tx, clinicId: string, documentId: string, limit: number) =>
  tx
    .select(fileColumns)
    .from(documentFiles)
    .innerJoin(users, eq(users.id, documentFiles.uploadedBy))
    .where(and(eq(documentFiles.clinicId, clinicId), eq(documentFiles.documentId, documentId)))
    .orderBy(desc(documentFiles.versionNumber))
    .limit(limit);

/** One file of a document; without `fileId`, the current one. */
export const selectFile = (
  tx: Tx,
  clinicId: string,
  { documentId, fileId }: { documentId: string; fileId?: string | undefined },
) =>
  tx
    .select(fileColumns)
    .from(documentFiles)
    .innerJoin(users, eq(users.id, documentFiles.uploadedBy))
    .where(
      and(
        eq(documentFiles.clinicId, clinicId),
        eq(documentFiles.documentId, documentId),
        fileId ? eq(documentFiles.id, fileId) : undefined,
      ),
    )
    .orderBy(desc(documentFiles.versionNumber))
    .limit(1)
    .then(firstRow);

/** The latest `limit` events, newest first. */
export const selectEvents = (tx: Tx, clinicId: string, documentId: string, limit: number) =>
  tx
    .select({
      id: documentEvents.id,
      kind: documentEvents.kind,
      at: documentEvents.at,
      actorName: users.fullName,
      fromType: documentEvents.fromType,
      toType: documentEvents.toType,
      fromTitle: documentEvents.fromTitle,
      toTitle: documentEvents.toTitle,
      fromDate: documentEvents.fromDate,
      toDate: documentEvents.toDate,
      fromVisitNumber: fromVisits.visitNumber,
      toVisitNumber: toVisits.visitNumber,
      reason: documentEvents.reason,
    })
    .from(documentEvents)
    .innerJoin(users, eq(users.id, documentEvents.actorId))
    .leftJoin(
      fromVisits,
      and(
        eq(fromVisits.clinicId, documentEvents.clinicId),
        eq(fromVisits.id, documentEvents.fromVisitId),
      ),
    )
    .leftJoin(
      toVisits,
      and(
        eq(toVisits.clinicId, documentEvents.clinicId),
        eq(toVisits.id, documentEvents.toVisitId),
      ),
    )
    .where(and(eq(documentEvents.clinicId, clinicId), eq(documentEvents.documentId, documentId)))
    .orderBy(desc(documentEvents.at), desc(documentEvents.id))
    .limit(limit);

export type EventRow = Awaited<ReturnType<typeof selectEvents>>[number];

export const lockDocument = (tx: Tx, clinicId: string, id: string) =>
  tx
    .select()
    .from(documents)
    .where(and(eq(documents.clinicId, clinicId), eq(documents.id, id)))
    .for("update")
    .then(firstRow);

/** The clinic day a moment falls on. */
export const selectDayOf = (tx: Tx, clinicId: string, at: Date) =>
  tx
    .select({
      day: sql<string>`(${at.toISOString()}::timestamptz at time zone ${clinics.timezone})::date::text`,
    })
    .from(clinics)
    .where(eq(clinics.id, clinicId))
    .then(firstRow);

/** `undefined` when the id is already taken, also by another clinic's document. */
export const insertDocument = (tx: Tx, row: typeof documents.$inferInsert) =>
  tx
    .insert(documents)
    .values(row)
    .onConflictDoNothing({ target: documents.id })
    .returning({ id: documents.id })
    .then(firstRow);

/** `undefined` when the id is already taken. */
export const insertFile = (tx: Tx, row: typeof documentFiles.$inferInsert) =>
  tx
    .insert(documentFiles)
    .values(row)
    .onConflictDoNothing({ target: documentFiles.id })
    .returning({ id: documentFiles.id })
    .then(firstRow);

export const insertEvent = (tx: Tx, row: typeof documentEvents.$inferInsert) =>
  tx.insert(documentEvents).values(row);

export const updateDocument = (
  tx: Tx,
  document: DocumentRow,
  userId: string,
  set: Partial<
    Pick<
      DocumentRow,
      | "type"
      | "title"
      | "documentDate"
      | "sortDate"
      | "visitId"
      | "errorAt"
      | "errorBy"
      | "errorReason"
    >
  >,
) =>
  tx
    .update(documents)
    .set({
      ...set,
      version: sql`${documents.version} + 1`,
      updatedBy: userId,
      updatedAt: new Date(),
    })
    .where(and(eq(documents.clinicId, document.clinicId), eq(documents.id, document.id)));
