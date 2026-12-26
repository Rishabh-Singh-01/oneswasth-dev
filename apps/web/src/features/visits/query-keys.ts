import { dayKeys } from "../../lib/query-keys";

export const visitKeys = {
  all: dayKeys.visits,
  detail: (visitId: string) => [...visitKeys.all, "detail", visitId] as const,
  history: (patientId: string) => [...visitKeys.all, "history", patientId] as const,
  /** The patient's last completed visit. */
  previous: (patientId: string) => [...visitKeys.all, "previous", patientId] as const,
};
