import type { CorrectionStatus } from "@oneswasth/shared";
import { and, asc, eq, gt } from "drizzle-orm";
import { patientCorrectionSuggestions, patients, users } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { firstRow } from "../../lib/rows";

const corrections = patientCorrectionSuggestions;
const correctionColumns = {
  id: corrections.id,
  patientId: corrections.patientId,
  note: corrections.note,
  status: corrections.status,
  createdAt: corrections.createdAt,
  suggestedBy: users.fullName,
};

export const selectCorrection = (tx: Tx, clinicId: string, id: string) =>
  tx
    .select(correctionColumns)
    .from(corrections)
    .innerJoin(users, eq(users.id, corrections.suggestedBy))
    .where(and(eq(corrections.clinicId, clinicId), eq(corrections.id, id)))
    .then(firstRow);

/** A patient's open suggestions, oldest first. */
export const selectOpenCorrectionsOf = (
  tx: Tx,
  clinicId: string,
  patientId: string,
  limit: number,
) =>
  tx
    .select(correctionColumns)
    .from(corrections)
    .innerJoin(users, eq(users.id, corrections.suggestedBy))
    .where(
      and(
        eq(corrections.clinicId, clinicId),
        eq(corrections.patientId, patientId),
        eq(corrections.status, "open"),
      ),
    )
    .orderBy(asc(corrections.id))
    .limit(limit);

/** The clinic's open suggestions with their patient, oldest first, keyset on `id`. */
export const selectOpenCorrections = (
  tx: Tx,
  clinicId: string,
  afterId: string | undefined,
  limit: number,
) =>
  tx
    .select({
      ...correctionColumns,
      patientName: patients.fullName,
      patientNumber: patients.patientNumber,
    })
    .from(corrections)
    .innerJoin(users, eq(users.id, corrections.suggestedBy))
    .innerJoin(
      patients,
      and(eq(patients.clinicId, corrections.clinicId), eq(patients.id, corrections.patientId)),
    )
    .where(
      and(
        eq(corrections.clinicId, clinicId),
        eq(corrections.status, "open"),
        afterId ? gt(corrections.id, afterId) : undefined,
      ),
    )
    .orderBy(asc(corrections.id))
    .limit(limit);

export const insertCorrection = (tx: Tx, row: typeof corrections.$inferInsert) =>
  tx
    .insert(corrections)
    .values(row)
    .onConflictDoNothing({ target: corrections.id })
    .returning({ id: corrections.id })
    .then(firstRow);

export const lockCorrection = (tx: Tx, clinicId: string, id: string) =>
  tx
    .select({ id: corrections.id, patientId: corrections.patientId, status: corrections.status })
    .from(corrections)
    .where(and(eq(corrections.clinicId, clinicId), eq(corrections.id, id)))
    .for("update")
    .then(firstRow);

export const resolveCorrection = (
  tx: Tx,
  clinicId: string,
  id: string,
  userId: string,
  status: Exclude<CorrectionStatus, "open">,
) =>
  tx
    .update(corrections)
    .set({ status, resolvedBy: userId, resolvedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(corrections.clinicId, clinicId), eq(corrections.id, id)));
