import { and, desc, eq, exists, inArray, lt, lte, or, type SQL, sql } from "drizzle-orm";
import { followUps, patientCounters, patients, users } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { firstRow } from "../../lib/rows";
import { containsPattern, type SearchTerm } from "./patients.search";

/** What a patient list or match needs (see `toPatientSummary`). */
export const summaryColumns = {
  id: patients.id,
  patientNumber: patients.patientNumber,
  fullName: patients.fullName,
  dob: patients.dob,
  ageYears: patients.ageYears,
  ageRecordedOn: patients.ageRecordedOn,
  gender: patients.gender,
  mobileE164: patients.mobileE164,
  createdAt: patients.createdAt,
};
const recordColumns = {
  ...summaryColumns,
  additionalContact: patients.additionalContact,
  version: patients.version,
};

/** The 10 digits after `+91`, so typing `91` does not match every mobile. */
const subscriber = sql`substr(${patients.mobileE164}, 4)`;

function matches(term: SearchTerm): SQL | undefined {
  if (term.kind === "name") {
    return sql`${patients.nameSearch} like ${containsPattern(term.text)}`;
  }
  const any = [
    ...(term.mobile ? [sql`${subscriber} like ${containsPattern(term.mobile)}`] : []),
    ...(term.patientNumber === undefined ? [] : [eq(patients.patientNumber, term.patientNumber)]),
  ];
  return any.length > 0 ? or(...any) : sql`false`;
}

/** Has an active follow-up that is due by `date`. */
const hasFollowUpDueBy = (tx: Tx, date: string) =>
  exists(
    tx
      .select({ one: sql`1` })
      .from(followUps)
      .where(
        and(
          eq(followUps.clinicId, patients.clinicId),
          eq(followUps.patientId, patients.id),
          eq(followUps.status, "active"),
          lte(followUps.dueDate, date),
        ),
      ),
  );

type PatientFilter = {
  terms: SearchTerm[];
  /** Only patients with a follow-up due by this day. */
  followUpDueBy: string | undefined;
  beforeNumber: number | undefined;
  limit: number;
};

/** Newest first, keyset on the patient number (unique in a clinic). Every term must match. */
export const selectPatients = (
  tx: Tx,
  clinicId: string,
  { terms, followUpDueBy, beforeNumber, limit }: PatientFilter,
) =>
  tx
    .select(summaryColumns)
    .from(patients)
    .where(
      and(
        eq(patients.clinicId, clinicId),
        beforeNumber === undefined ? undefined : lt(patients.patientNumber, beforeNumber),
        followUpDueBy === undefined ? undefined : hasFollowUpDueBy(tx, followUpDueBy),
        ...terms.map(matches),
      ),
    )
    .orderBy(desc(patients.patientNumber))
    .limit(limit);

export type SummaryRow = Awaited<ReturnType<typeof selectPatients>>[number];

export const selectPatientsById = (tx: Tx, clinicId: string, ids: string[]) =>
  tx
    .select(summaryColumns)
    .from(patients)
    .where(and(eq(patients.clinicId, clinicId), inArray(patients.id, ids)));

/**
 * Patients whose name has a word similar to each of `words`, best first. The other terms (digits)
 * still have to match. Compared word by word, so a surname typed right does not hide a wrong name.
 */
export function selectSimilarNames(
  tx: Tx,
  clinicId: string,
  words: string[],
  others: SearchTerm[],
  rules: { minSimilarity: number; limit: number },
) {
  const scores = words.map(
    (w) => sql`extensions.strict_word_similarity(${w}::text, ${patients.nameSearch})`,
  );
  return tx
    .select(summaryColumns)
    .from(patients)
    .where(
      and(
        eq(patients.clinicId, clinicId),
        ...others.map(matches),
        ...scores.map((s) => sql`${s} >= ${rules.minSimilarity}::float8`),
      ),
    )
    .orderBy(desc(sql`(${sql.join(scores, sql` + `)})`), desc(patients.patientNumber))
    .limit(rules.limit);
}

export const countPatients = (tx: Tx, clinicId: string) =>
  tx
    .select({ n: sql<number>`count(*)::int` })
    .from(patients)
    .where(eq(patients.clinicId, clinicId))
    .then((r) => r[0]?.n ?? 0);

export const selectPatient = (tx: Tx, clinicId: string, patientId: string) =>
  tx
    .select({ ...recordColumns, registeredBy: users.fullName })
    .from(patients)
    .innerJoin(users, eq(users.id, patients.createdBy))
    .where(and(eq(patients.clinicId, clinicId), eq(patients.id, patientId)))
    .then(firstRow);

export const lockPatient = (tx: Tx, clinicId: string, patientId: string) =>
  tx
    .select(recordColumns)
    .from(patients)
    .where(and(eq(patients.clinicId, clinicId), eq(patients.id, patientId)))
    .for("update")
    .then(firstRow);

/** `undefined` when the id is already taken (a replay, or another clinic's row). */
export const insertPatient = (tx: Tx, row: typeof patients.$inferInsert) =>
  tx
    .insert(patients)
    .values(row)
    .onConflictDoNothing({ target: patients.id })
    .returning({ id: patients.id })
    .then(firstRow);

export const updatePatient = (
  tx: Tx,
  clinicId: string,
  patientId: string,
  userId: string,
  set: Partial<typeof patients.$inferInsert>,
) =>
  tx
    .update(patients)
    .set({
      ...set,
      version: sql`${patients.version} + 1`,
      updatedBy: userId,
      updatedAt: new Date(),
    })
    .where(and(eq(patients.clinicId, clinicId), eq(patients.id, patientId)));

/** Row-locks the clinic's counter (created on first use); returns the last number given out. */
export async function lockCounter(tx: Tx, clinicId: string, start: number): Promise<number> {
  await tx
    .insert(patientCounters)
    .values({ clinicId, lastNumber: start })
    .onConflictDoNothing({ target: patientCounters.clinicId });
  const rows = await tx
    .select({ lastNumber: patientCounters.lastNumber })
    .from(patientCounters)
    .where(eq(patientCounters.clinicId, clinicId))
    .for("update");
  return rows[0]?.lastNumber ?? start;
}

export const setCounter = (tx: Tx, clinicId: string, lastNumber: number) =>
  tx
    .update(patientCounters)
    .set({ lastNumber, updatedAt: new Date() })
    .where(eq(patientCounters.clinicId, clinicId));
