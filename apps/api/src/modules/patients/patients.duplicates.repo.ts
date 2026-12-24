import type { Gender } from "@oneswasth/shared";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { patients } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";
import { summaryColumns } from "./patients.repo";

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
