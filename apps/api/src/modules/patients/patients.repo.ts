import type { CorrectionStatus, Gender } from "@oneswasth/shared";
import { and, asc, desc, eq, gt, lt, or, type SQL, sql } from "drizzle-orm";
import {
  clinics,
  patientCorrectionSuggestions,
  patientCounters,
  patients,
  users,
} from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { containsPattern, type SearchTerm } from "./patients.search";

const first = <T>(rows: T[]): T | undefined => rows[0];

export const selectTimezone = (tx: Tx, clinicId: string) =>
  tx
    .select({ timezone: clinics.timezone })
    .from(clinics)
    .where(eq(clinics.id, clinicId))
    .then((r) => r[0]?.timezone);

// ---- patients --------------------------------------------------------------------------------------

const summaryColumns = {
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

/** Newest first, keyset on the patient number (unique in a clinic). Every term must match. */
export const selectPatients = (
  tx: Tx,
  clinicId: string,
  terms: SearchTerm[],
  beforeNumber: number | undefined,
  limit: number,
) =>
  tx
    .select(summaryColumns)
    .from(patients)
    .where(
      and(
        eq(patients.clinicId, clinicId),
        beforeNumber === undefined ? undefined : lt(patients.patientNumber, beforeNumber),
        ...terms.map(matches),
      ),
    )
    .orderBy(desc(patients.patientNumber))
    .limit(limit);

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
    .then(first);

export const lockPatient = (tx: Tx, clinicId: string, patientId: string) =>
  tx
    .select(recordColumns)
    .from(patients)
    .where(and(eq(patients.clinicId, clinicId), eq(patients.id, patientId)))
    .for("update")
    .then(first);

/** `undefined` when the id is already taken (a replay, or another clinic's row). */
export const insertPatient = (tx: Tx, row: typeof patients.$inferInsert) =>
  tx
    .insert(patients)
    .values(row)
    .onConflictDoNothing({ target: patients.id })
    .returning({ id: patients.id })
    .then(first);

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

// ---- possible duplicates -----------------------------------------------------------------------------

export type DuplicateProbe = {
  nameSearch: string | null;
  mobileE164: string | null;
  age: number | null;
  gender: Gender | null;
};
export type DuplicateRules = { minSimilarity: number; maxAgeGap: number; limit: number };

/**
 * Patients that may be the same person: the same mobile, or a similar name with no conflicting age
 * or gender. The likely same person first, then the best match. `similarity` is pg_trgm's, installed by the bootstrap.
 */
export function selectPossibleDuplicates(
  tx: Tx,
  clinicId: string,
  probe: DuplicateProbe,
  today: string,
  rules: DuplicateRules,
) {
  const sameMobile = sql<boolean>`coalesce(${patients.mobileE164} = ${probe.mobileE164}::text, false)`;
  const score = sql<number>`coalesce(extensions.similarity(${patients.nameSearch}, ${probe.nameSearch}::text), 0)`;
  const age = sql`coalesce(
    date_part('year', age(${today}::date, ${patients.dob})),
    ${patients.ageYears} + date_part('year', age(${today}::date, ${patients.ageRecordedOn})))`;
  const ageFits = sql`coalesce(abs(${age} - ${probe.age}::int) <= ${rules.maxAgeGap}::int, true)`;
  const genderFits = sql`coalesce(${patients.gender}::text = ${probe.gender}::text, true)`;
  const similar = and(sql`${score} >= ${rules.minSimilarity}::float8`, ageFits, genderFits);
  const likelySame = sql<boolean>`(${sameMobile} and ${similar})`;
  return tx
    .select({ ...summaryColumns, sameMobile, score, likelySame })
    .from(patients)
    .where(
      and(
        eq(patients.clinicId, clinicId),
        or(eq(patients.mobileE164, sql`${probe.mobileE164}::text`), similar),
      ),
    )
    .orderBy(desc(likelySame), desc(sameMobile), desc(score), desc(patients.patientNumber))
    .limit(rules.limit);
}

// ---- correction suggestions ---------------------------------------------------------------------------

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
    .then(first);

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
    .then(first);

export const lockCorrection = (tx: Tx, clinicId: string, id: string) =>
  tx
    .select({ id: corrections.id, patientId: corrections.patientId, status: corrections.status })
    .from(corrections)
    .where(and(eq(corrections.clinicId, clinicId), eq(corrections.id, id)))
    .for("update")
    .then(first);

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
