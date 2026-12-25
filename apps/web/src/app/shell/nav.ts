import type { Role } from "@oneswasth/shared";
import type { IconName } from "../../components/ui/icon-names";

/** The signed-in user's own account page; reachable by every role. */
export const PROFILE_PATH = "/profile";

type NavItem = {
  /** Route path, also the key used to look the item up from the URL. */
  path: string;
  /** Pages opened from this item that live under another path: the item stays marked on them. */
  also?: readonly string[];
  icon: IconName;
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
    | "setupSummary"
    | "clinicProfile"
    | "hours"
    | "contact"
    | "manageDoctors"
    | "manageReceptionists"
    | "doctorWorkspace";
};

type NavSection = {
  /** Key under `nav:sections.*`. */
  key: "reception" | "clinic" | "today" | "patients" | "me" | "setup" | "staff" | "switch";
  items: NavItem[];
};

const FRONT_DESK: NavItem[] = [
  { path: "/dashboard", icon: "space_dashboard", label: "dashboard" },
  { path: "/queue", icon: "format_list_numbered", label: "queue" },
  { path: "/patients", also: ["/visits"], icon: "group", label: "patients" },
  { path: "/appointments", icon: "calendar_today", label: "appointments" },
  { path: "/follow-ups", icon: "event_repeat", label: "followUps" },
];

const CLINIC_INFO: NavItem = { path: "/clinic-settings", icon: "tune", label: "clinicSettings" };

const TODAY: NavItem[] = [
  { path: "/dashboard", icon: "space_dashboard", label: "dashboard" },
  { path: "/my-queue", icon: "format_list_numbered", label: "myQueue" },
  { path: "/my-appointments", icon: "calendar_today", label: "myAppointments" },
];

const DOCTOR_PATIENTS: NavItem[] = [
  {
    path: "/patient-search",
    also: ["/patients", "/visits"],
    icon: "person_search",
    label: "patientSearch",
  },
  { path: "/my-follow-ups", icon: "event_repeat", label: "myFollowUps" },
];

const ME: NavItem[] = [
  { path: "/my-availability", icon: "schedule", label: "myAvailability" },
  { path: PROFILE_PATH, icon: "account_circle", label: "profile" },
];

const SETUP: NavItem[] = [
  { path: "/setup", icon: "checklist", label: "setupSummary" },
  { path: "/setup/profile", icon: "storefront", label: "clinicProfile" },
  { path: "/setup/hours", icon: "schedule", label: "hours" },
  { path: "/setup/contact", icon: "chat", label: "contact" },
];

const STAFF: NavItem[] = [
  { path: "/setup/doctors", icon: "stethoscope", label: "manageDoctors" },
  { path: "/setup/receptionists", icon: "badge", label: "manageReceptionists" },
];

/** The rail links that lead into the other workspace (owner who is also a doctor). */
const TO_DOCTOR: NavItem = { path: "/dashboard", icon: "swap_horiz", label: "doctorWorkspace" };
const TO_OWNER: NavItem = { path: "/setup", icon: "swap_horiz", label: "clinicSettings" };

export type Nav = { home: string; items: NavItem[] };

/**
 * The pages a role set may open (IA §6), and where it starts. This only hides links: the API stays
 * authoritative. `setupOnly` (an owner setting up an inactive clinic) keeps just the owner pages.
 * The doctor's view-only Clinic settings is left out for an owner, who edits it under Setup.
 */
export function navFor(roles: readonly Role[], opts: { setupOnly?: boolean } = {}): Nav {
  const has = (r: Role) => roles.includes(r);
  const owner = [...SETUP, ...STAFF];
  const wanted: NavItem[] = opts.setupOnly
    ? owner
    : [
        ...(has("receptionist") ? [...FRONT_DESK, CLINIC_INFO] : []),
        ...(has("doctor") ? [...TODAY, ...DOCTOR_PATIENTS, ...ME] : []),
        ...(has("doctor") && !has("owner") ? [CLINIC_INFO] : []),
        ...(has("owner") ? owner : []),
      ];
  const items = wanted.filter((item, i) => wanted.findIndex((o) => o.path === item.path) === i);
  const home = !opts.setupOnly && (has("receptionist") || has("doctor")) ? "/dashboard" : "/setup";
  return { home, items };
}

type Workspace = "owner" | "doctor" | "reception";
export type Rail = { workspace: Workspace; sections: NavSection[] };

const inSetup = (pathname: string) => pathname === "/setup" || pathname.startsWith("/setup/");

/** Which workspace the URL is in: `/setup*` is the owner's, everything else the person's own. */
function workspaceOf(roles: readonly Role[], pathname: string, setupOnly: boolean): Workspace {
  const has = (r: Role) => roles.includes(r);
  const onlyOwner = !(has("doctor") || has("receptionist"));
  if (setupOnly || (has("owner") && (onlyOwner || inSetup(pathname)))) {
    return "owner";
  }
  return has("doctor") ? "doctor" : "reception";
}

function sectionsOf(workspace: Workspace, canSwitch: boolean, isOwner: boolean): NavSection[] {
  if (workspace === "owner") {
    return [
      { key: "setup", items: SETUP },
      { key: "staff", items: STAFF },
      ...(canSwitch ? [{ key: "switch" as const, items: [TO_DOCTOR] }] : []),
    ];
  }
  if (workspace === "doctor") {
    return [
      { key: "today", items: TODAY },
      { key: "patients", items: DOCTOR_PATIENTS },
      { key: "me", items: ME },
      ...(canSwitch ? [{ key: "switch" as const, items: [TO_OWNER] }] : []),
      ...(isOwner ? [] : [{ key: "clinic" as const, items: [CLINIC_INFO] }]),
    ];
  }
  return [
    { key: "reception", items: FRONT_DESK },
    { key: "clinic", items: [CLINIC_INFO] },
  ];
}

/**
 * What the rail shows at `pathname`. The workspace comes from the URL, so there is no stored state.
 * The switch links show only to an owner who is also a doctor, in an active clinic.
 */
export function railFor(
  roles: readonly Role[],
  pathname: string,
  opts: { setupOnly?: boolean } = {},
): Rail {
  const setupOnly = opts.setupOnly ?? false;
  const isOwner = roles.includes("owner");
  const workspace = workspaceOf(roles, pathname, setupOnly);
  const canSwitch = !setupOnly && isOwner && roles.includes("doctor");
  return { workspace, sections: sectionsOf(workspace, canSwitch, isOwner) };
}
