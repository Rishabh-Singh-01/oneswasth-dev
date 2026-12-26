import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { documents } from "../../db/schema";
import type { Tx } from "../../db/with-clinic-tx";

const ofType = (type: string) =>
  sql<number>`(count(*) filter (where ${documents.type} = ${type}))::int`;

/** What each visit has on file, without what was entered in error. */
export const selectCountsOfVisits = (tx: Tx, clinicId: string, visitIds: string[]) =>
  tx
    .select({
      visitId: documents.visitId,
      prescriptions: ofType("prescription"),
      medicalReports: ofType("medical_report"),
      others: ofType("other"),
    })
    .from(documents)
    .where(
      and(
        eq(documents.clinicId, clinicId),
        inArray(documents.visitId, visitIds),
        isNull(documents.errorAt),
      ),
    )
    .groupBy(documents.visitId);
