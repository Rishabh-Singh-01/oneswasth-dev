/** Search text and probes live only in memory: never in the URL or in storage (SEC-PHI-1). */
export const patientKeys = {
  all: ["patients"] as const,
  searches: () => [...patientKeys.all, "search"] as const,
  search: (query: string, followUpDue: boolean) =>
    [...patientKeys.searches(), query, followUpDue] as const,
  recentlySeen: () => [...patientKeys.all, "recently-seen"] as const,
  count: () => [...patientKeys.all, "count"] as const,
  detail: (patientId: string) => [...patientKeys.all, "detail", patientId] as const,
  duplicates: (probe = "") =>
    [...patientKeys.all, "duplicates", ...(probe ? [probe] : [])] as const,
  /** Not a request: what was typed in the search, kept for the registration form. */
  typed: () => [...patientKeys.all, "typed"] as const,
  corrections: () => [...patientKeys.all, "corrections"] as const,
};
