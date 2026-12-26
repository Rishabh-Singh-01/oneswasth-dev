import appointments from "./locales/hi/appointments.json";
import auth from "./locales/hi/auth.json";
import clinic from "./locales/hi/clinic.json";
import common from "./locales/hi/common.json";
import documents from "./locales/hi/documents.json";
import errors from "./locales/hi/errors.json";
import followUps from "./locales/hi/followUps.json";
import nav from "./locales/hi/nav.json";
import patients from "./locales/hi/patients.json";
import profile from "./locales/hi/profile.json";
import queue from "./locales/hi/queue.json";
import staff from "./locales/hi/staff.json";
import visits from "./locales/hi/visits.json";

/** Hindi texts: loaded only when Hindi is used. */
export const hi = {
  appointments,
  auth,
  clinic,
  common,
  documents,
  errors,
  followUps,
  nav,
  patients,
  profile,
  queue,
  staff,
  visits,
} as const;
