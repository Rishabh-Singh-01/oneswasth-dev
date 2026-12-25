import auth from "./locales/en/auth.json";
import clinic from "./locales/en/clinic.json";
import common from "./locales/en/common.json";
import errors from "./locales/en/errors.json";
import nav from "./locales/en/nav.json";
import patients from "./locales/en/patients.json";
import profile from "./locales/en/profile.json";
import queue from "./locales/en/queue.json";
import staff from "./locales/en/staff.json";
import visits from "./locales/en/visits.json";

/** English texts: the fallback, always loaded. */
export const en = {
  auth,
  clinic,
  common,
  errors,
  nav,
  patients,
  profile,
  queue,
  staff,
  visits,
} as const;
