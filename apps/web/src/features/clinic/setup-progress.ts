import type { SetupItem, SetupResponse } from "@oneswasth/shared";

/** The steps in the order the owner meets them, and the page that fixes each (none: done by OneSwasth). */
export const SETUP_STEPS: readonly { item: SetupItem; path: string | undefined }[] = [
  { item: "clinic_profile", path: "/setup/profile" },
  { item: "clinic_hours", path: "/setup/hours" },
  { item: "doctor", path: "/setup/doctors" },
  { item: "receptionist", path: "/setup/receptionists" },
  { item: "owner_account", path: undefined },
];

/** How far setup is, and the first step still to do (none when everything is done). */
export function progressOf(setup: SetupResponse) {
  const isDone = (item: SetupItem) => setup.items.some((i) => i.item === item && i.done);
  return {
    done: setup.items.filter((i) => i.done).length,
    total: setup.items.length,
    isDone,
    next: SETUP_STEPS.find((s) => s.path !== undefined && !isDone(s.item)),
  };
}
