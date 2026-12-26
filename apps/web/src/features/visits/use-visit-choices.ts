import { useVisitHistory } from "./api";

/** The visits a document can be linked to, newest first, and the clinic's today. */
export function useVisitChoices(patientId: string) {
  const history = useVisitHistory(patientId).data;
  const today = history?.pages[0]?.clinicDate;
  return today === undefined
    ? undefined
    : {
        today,
        visits:
          history?.pages.flatMap((p) => p.items).filter((v) => v.status !== "cancelled") ?? [],
      };
}
