export const staffKeys = {
  all: ["staff"] as const,
  doctors: () => [...staffKeys.all, "doctors"] as const,
  doctor: (id: string) => [...staffKeys.doctors(), id] as const,
  impact: (id: string) => [...staffKeys.doctor(id), "impact"] as const,
  leave: (id: string) => [...staffKeys.doctor(id), "leave"] as const,
  receptionists: () => [...staffKeys.all, "receptionists"] as const,
};
