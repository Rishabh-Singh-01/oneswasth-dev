export const clinicKeys = {
  all: ["clinic"] as const,
  detail: () => [...clinicKeys.all, "detail"] as const,
  setup: () => [...clinicKeys.all, "setup"] as const,
  hours: () => [...clinicKeys.all, "hours"] as const,
  dateExceptions: (filters?: object) =>
    [...clinicKeys.all, "date-exceptions", filters ?? {}] as const,
};
