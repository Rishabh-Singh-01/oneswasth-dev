export const visitKeys = {
  all: ["visits"] as const,
  detail: (visitId: string) => [...visitKeys.all, "detail", visitId] as const,
  history: (patientId: string) => [...visitKeys.all, "history", patientId] as const,
  /** The patient's last completed visit. */
  previous: (patientId: string) => [...visitKeys.all, "previous", patientId] as const,
};
