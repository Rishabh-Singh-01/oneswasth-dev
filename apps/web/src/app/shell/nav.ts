import type { Role } from "@oneswasth/shared";

/** The signed-in user's own account page; reachable by every role, not part of the sections. */
export const PROFILE_PATH = "/profile";

type NavItem = {
  /** Route path, also the key used to look the item up from the URL. */
  path: string;
  icon: string;
  /** Key under `nav:items.*`. */
  label:
    | "dashboard"
    | "queue"
    | "patients"
    | "appointments"
    | "followUps"
    | "clinicSettings"
    | "myQueue"
    | "myAppointments"
    | "patientSearch"
    | "myFollowUps"
    | "myAvailability"
    | "profile"
    | "backToSetup"
    | "setupSummary"
    | "clinicProfile"
    | "hours"
    | "contact"
    | "manageDoctors"
    | "manageReceptionists";
};

type NavSection = {
  key: "reception" | "doctor" | "clinicSetup" | "account";
  items: NavItem[];
};

const RECEPTION: NavItem[] = [
  { path: "/dashboard", icon: "dashboard", label: "dashboard" },
  { path: "/queue", icon: "format_list_numbered", label: "queue" },
  { path: "/patients", icon: "group", label: "patients" },
  { path: "/appointments", icon: "calendar_today", label: "appointments" },
  { path: "/follow-ups", icon: "event_repeat", label: "followUps" },
  { path: "/clinic-settings", icon: "settings", label: "clinicSettings" },
];

const DOCTOR: NavItem[] = [
  { path: "/dashboard", icon: "dashboard", label: "dashboard" },
  { path: "/my-queue", icon: "format_list_numbered", label: "myQueue" },
  { path: "/my-appointments", icon: "calendar_today", label: "myAppointments" },
  { path: "/patient-search", icon: "person_search", label: "patientSearch" },
  { path: "/my-follow-ups", icon: "event_repeat", label: "myFollowUps" },
  { path: "/my-availability", icon: "schedule", label: "myAvailability" },
  { path: "/clinic-settings", icon: "settings", label: "clinicSettings" },
  { path: PROFILE_PATH, icon: "account_circle", label: "profile" },
];

const OWNER: NavItem[] = [
  { path: "/setup", icon: "checklist", label: "setupSummary" },
  { path: "/setup/profile", icon: "storefront", label: "clinicProfile" },
  { path: "/setup/contact", icon: "chat", label: "contact" },
  { path: "/setup/hours", icon: "schedule", label: "hours" },
  { path: "/setup/doctors", icon: "stethoscope", label: "manageDoctors" },
  { path: "/setup/receptionists", icon: "badge", label: "manageReceptionists" },
];

/** What the rail shows on My Profile while the owner is still setting up: a way back, then Profile. */
const SETUP_ACCOUNT: NavItem[] = [
  { path: "/setup", icon: "arrow_back", label: "backToSetup" },
  { path: PROFILE_PATH, icon: "account_circle", label: "profile" },
];

const notClinicSettings = (i: NavItem) => i.path !== "/clinic-settings";

export type Nav = { sections: NavSection[]; home: string; items: NavItem[] };

/** The reduced rail of My Profile for an owner in setup (the design's "Back to Setup" and "My Profile"). */
export function setupAccountNav(): Nav {
  return {
    sections: [{ key: "account", items: SETUP_ACCOUNT }],
    home: "/setup",
    items: SETUP_ACCOUNT,
  };
}

/** The sections a role set gets, in order (before duplicate paths are dropped). */
function wantedSections(
  roles: readonly Role[],
  setupOnly: boolean,
): [NavSection["key"], NavItem[]][] {
  const has = (r: Role) => roles.includes(r);
  if (setupOnly) {
    return [["clinicSetup", OWNER]];
  }
  const wanted: [NavSection["key"], NavItem[]][] = [];
  if (has("receptionist")) {
    wanted.push(["reception", RECEPTION]);
  }
  if (has("doctor")) {
    wanted.push(["doctor", has("owner") ? DOCTOR.filter(notClinicSettings) : DOCTOR]);
  }
  if (has("owner")) {
    wanted.push(["clinicSetup", OWNER]);
  }
  return wanted;
}

/**
 * What the rail shows for a role set (IA §6). This only hides links: the API stays authoritative.
 * A path shared by two roles (the dashboard) appears once, in the first section that has it.
 * `setupOnly` (an owner setting up an inactive clinic) keeps just the owner section.
 * The doctor's view-only Clinic Settings is left out for an owner, who edits it under Setup.
 */
export function navFor(roles: readonly Role[], opts: { setupOnly?: boolean } = {}): Nav {
  const has = (r: Role) => roles.includes(r);
  const wanted = wantedSections(roles, opts.setupOnly ?? false);

  const seen = new Set<string>();
  const sections: NavSection[] = [];
  for (const [key, items] of wanted) {
    const fresh = items.filter((i) => !seen.has(i.path));
    for (const i of fresh) {
      seen.add(i.path);
    }
    if (fresh.length) {
      sections.push({ key, items: fresh });
    }
  }
  const items = sections.flatMap((s) => s.items);
  const home = !opts.setupOnly && (has("receptionist") || has("doctor")) ? "/dashboard" : "/setup";
  return { sections, home, items };
}
