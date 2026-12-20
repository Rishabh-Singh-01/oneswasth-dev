export const clinicKeys = {
  all: ["clinic"] as const,
  detail: () => [...clinicKeys.all, "detail"] as const,
  hours: () => [...clinicKeys.all, "hours"] as const,
  dateExceptions: () => [...clinicKeys.all, "date-exceptions"] as const,
};
