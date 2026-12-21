import { z } from "zod";

/** The mandatory items a clinic completes before it can be activated (P2 plan §1). */
export const SetupItem = z.enum([
  "clinic_profile",
  "owner_account",
  "doctor",
  "receptionist",
  "clinic_hours",
]);
export type SetupItem = z.infer<typeof SetupItem>;

/** Plain facts read from the DB; the rules that turn them into a checklist live here only. */
export type SetupFacts = {
  name: string | null;
  address: string | null;
  city: string | null;
  primaryPhone: string | null;
  activeOwners: number;
  /** Active doctors that have at least one active weekly block. */
  scheduledActiveDoctors: number;
  activeReceptionists: number;
  activeHoursBlocks: number;
};

export type SetupChecklist = {
  items: { item: SetupItem; done: boolean }[];
  isComplete: boolean;
};

const filled = (v: string | null): boolean => v !== null && v.trim() !== "";

export function setupChecklist(f: SetupFacts): SetupChecklist {
  const done: Record<SetupItem, boolean> = {
    clinic_profile: filled(f.name) && filled(f.address) && filled(f.city) && filled(f.primaryPhone),
    owner_account: f.activeOwners > 0,
    doctor: f.scheduledActiveDoctors > 0,
    receptionist: f.activeReceptionists > 0,
    clinic_hours: f.activeHoursBlocks > 0,
  };
  return {
    items: SetupItem.options.map((item) => ({ item, done: done[item] })),
    isComplete: SetupItem.options.every((item) => done[item]),
  };
}
