import { useVisitHistory } from "./api";

/** For the patient summary: how many visits, and the last completed one among the newest. */
export function useVisitSummary(patientId: string) {
  const query = useVisitHistory(patientId);
  const visits = query.data?.pages.flatMap((p) => p.items);
  return visits
    ? {
        /** `25+` while older ones are not loaded. */
        count: `${visits.length}${query.hasNextPage ? "+" : ""}`,
        lastCompleted: visits.find((v) => v.status === "completed")?.clinicDate,
      }
    : undefined;
}
