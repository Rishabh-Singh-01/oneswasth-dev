import {
  ageOn,
  type FindDuplicatesRequest,
  type FindDuplicatesResponse,
  type PatientMatch,
} from "@oneswasth/shared";
import { type ClinicCtx, type Tx, withClinicTx } from "../../db/with-clinic-tx";
import { clinicDateOf } from "../clinic";
import * as repo from "./patients.duplicates.repo";
import { toPatientSummary } from "./patients.mapper";
import { normalizeName } from "./patients.search";

/**
 * When an existing patient counts as a possible duplicate. Tune here. At 0.5, "Ramesh Patil" matches
 * "Ramesh" and "Rameshwar Patil" but not "Suresh Patil" (0.44), a different person.
 */
const RULES: repo.DuplicateRules = { minSimilarity: 0.5, maxAgeGap: 3, limit: 5 };

/** The best possible duplicates of the person described, inside the caller's transaction. */
export async function matchDuplicates(
  tx: Tx,
  clinicId: string,
  person: FindDuplicatesRequest,
  today: string,
): Promise<PatientMatch[]> {
  if (!person.fullName && !person.mobileE164) {
    return [];
  }
  const probe = {
    nameSearch: person.fullName ? normalizeName(person.fullName) : null,
    mobileE164: person.mobileE164 ?? null,
    age: person.dob
      ? ageOn({ dob: person.dob, ageYears: null, ageRecordedOn: null }, today)
      : (person.ageYears ?? null),
    gender: person.gender ?? null,
  };
  const rows = await repo.selectPossibleDuplicates(tx, clinicId, probe, today, RULES);
  return rows.map((r) => ({
    ...toPatientSummary(r, today),
    reasons: [
      ...(r.sameMobile ? (["mobile"] as const) : []),
      ...(r.score >= RULES.minSimilarity ? (["name"] as const) : []),
    ],
    likelySame: r.likelySame,
  }));
}

export function findDuplicates(
  ctx: ClinicCtx,
  person: FindDuplicatesRequest,
): Promise<FindDuplicatesResponse> {
  return withClinicTx(ctx, async (tx) => {
    const today = await clinicDateOf(tx, ctx.clinicId);
    return { items: await matchDuplicates(tx, ctx.clinicId, person, today) };
  });
}
