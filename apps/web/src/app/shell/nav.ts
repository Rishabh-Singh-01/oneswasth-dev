import type { Role } from "@oneswasth/shared";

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
    | "setupSummary"
    | "clinicProfile"
    | "hours"
    | "contact"
    | "manageDoctors"
    | "manageReceptionists";
};

type NavSection = { key: "reception" | "doctor" | "clinicSetup"; items: NavItem[] };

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
];

const OWNER: NavItem[] = [
  { path: "/setup", icon: "checklist", label: "setupSummary" },
  { path: "/setup/profile", icon: "domain", label: "clinicProfile" },
  { path: "/setup/hours", icon: "schedule", label: "hours" },
  { path: "/setup/contact", icon: "contact_phone", label: "contact" },
  { path: "/setup/doctors", icon: "stethoscope", label: "manageDoctors" },
  { path: "/setup/receptionists", icon: "badge", label: "manageReceptionists" },
];

/** The signed-in user's own account page; reachable by every role, not part of the sections. */
export const PROFILE_PATH = "/profile";

export type Nav = { sections: NavSection[]; home: string; items: NavItem[] };

/**
 * What the rail shows for a role set (IA §6). This only hides links: the API stays authoritative.
 * A path shared by two roles (the dashboard) appears once, in the first section that has it.
 */
export function navFor(roles: readonly Role[]): Nav {
  const has = (r: Role) => roles.includes(r);
  const wanted: [NavSection["key"], NavItem[]][] = [];
  if (has("receptionist")) wanted.push(["reception", RECEPTION]);
  if (has("doctor")) wanted.push(["doctor", DOCTOR]);
  if (has("owner")) wanted.push(["clinicSetup", OWNER]);

  const seen = new Set<string>();
  const sections: NavSection[] = [];
  for (const [key, items] of wanted) {
    const fresh = items.filter((i) => !seen.has(i.path));
    for (const i of fresh) seen.add(i.path);
    if (fresh.length) sections.push({ key, items: fresh });
  }
  const items = sections.flatMap((s) => s.items);
  const home = has("receptionist") || has("doctor") ? "/dashboard" : "/setup";
  return { sections, home, items };
}

export type RoleLabel = "owner" | "doctor" | "receptionist" | "ownerDoctor";

/** Which `nav:roles.*` label describes this role set ("Doctor & Clinic Owner" for both). */
export function roleLabel(roles: readonly Role[]): RoleLabel {
  if (roles.includes("owner") && roles.includes("doctor")) return "ownerDoctor";
  if (roles.includes("owner")) return "owner";
  if (roles.includes("doctor")) return "doctor";
  return "receptionist";
}
