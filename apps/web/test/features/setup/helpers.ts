import type {
  ClinicHoursResponse,
  ClinicResponse,
  DoctorDetail,
  DoctorSummary,
  ReceptionistSummary,
  SetupResponse,
} from "@oneswasth/shared";
import { vi } from "vitest";
import { getSupabase } from "../../../src/lib/supabase";
import { makeSupabase, type me, renderApp, SESSION } from "../auth/helpers";

/** Sign in as this profile and open `path` in the real app (router, gate, shell). */
export function openAs(
  path: string,
  profile: Parameters<typeof me>[0] = { roles: ["owner"], access: "inactive" },
) {
  const supa = makeSupabase(SESSION);
  vi.mocked(getSupabase).mockReturnValue(supa.fake as never);
  return { profile, ...renderApp(path) };
}

export const CLINIC: ClinicResponse = {
  id: "00000000-0000-7000-8000-000000000002",
  code: "demo",
  name: "Arogya Clinic",
  address: "12 MG Road",
  city: "Pune",
  primaryPhoneE164: "+912012345678",
  timezone: "Asia/Kolkata",
  setupStatus: "setup_incomplete",
  version: 3,
  settings: {
    defaultReminderChannel: "sms",
    receptionPhoneE164: "+912012345679",
    locationUrl: "https://maps.app.goo.gl/abc123",
    version: 2,
  },
};

export const HOURS: ClinicHoursResponse = {
  hoursVersion: 4,
  weekly: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, opensAt: "09:00", closesAt: "18:00" })),
};

export const SETUP: SetupResponse = {
  status: "setup_incomplete",
  isComplete: false,
  items: [
    { item: "clinic_profile", done: true },
    { item: "owner_account", done: true },
    { item: "doctor", done: false },
    { item: "receptionist", done: true },
    { item: "clinic_hours", done: false },
  ],
};

const DOCTOR_ID = "00000000-0000-7000-8000-0000000000d1";
export const DOCTOR: DoctorDetail = {
  id: DOCTOR_ID,
  fullName: "Dr Asha Rao",
  roles: ["doctor"],
  status: "active",
  specialization: "General medicine",
  room: "Room 1",
  slotMinutes: 15,
  weeklyBlockCount: 2,
  registrationNumber: "MH-1234",
  blocks: [
    { weekday: 1, startsAt: "10:00", endsAt: "14:00" },
    { weekday: 6, startsAt: "10:00", endsAt: "20:00" },
  ],
  version: 5,
};
export const DOCTOR_SUMMARY: DoctorSummary = {
  id: DOCTOR.id,
  fullName: DOCTOR.fullName,
  roles: ["owner", "doctor"],
  status: "active",
  specialization: DOCTOR.specialization,
  room: DOCTOR.room,
  slotMinutes: 15,
  weeklyBlockCount: 2,
};

export const RECEPTIONIST: ReceptionistSummary = {
  id: "00000000-0000-7000-8000-0000000000e1",
  fullName: "Meera Joshi",
  mobileE164: "+919876543210",
  status: "active",
};
