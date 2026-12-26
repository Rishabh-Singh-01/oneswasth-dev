import type { FollowUpStatus, FollowUpView } from "@oneswasth/shared";
import { dayKeys } from "../../lib/query-keys";

export type PatientFollowUpFilter = { status?: FollowUpStatus; visitId?: string };

export const followUpKeys = {
  all: dayKeys.followUps,
  /** Reception's list; without a doctor, everyone's. */
  list: (view: FollowUpView, doctorId: string) =>
    [...followUpKeys.all, "list", view, doctorId] as const,
  /** The signed-in doctor's own. */
  mine: (view: FollowUpView) => [...followUpKeys.all, "mine", view] as const,
  count: () => [...followUpKeys.all, "count"] as const,
  ofPatient: (patientId: string, filter: PatientFollowUpFilter) =>
    [...followUpKeys.all, "patient", patientId, filter] as const,
};
