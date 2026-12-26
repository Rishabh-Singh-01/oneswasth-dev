import appointments from "./locales/en/appointments.json";
import clinic from "./locales/en/clinic.json";
import documents from "./locales/en/documents.json";
import followUps from "./locales/en/followUps.json";
import patients from "./locales/en/patients.json";
import queue from "./locales/en/queue.json";
import staff from "./locales/en/staff.json";
import visits from "./locales/en/visits.json";

/** English texts of the signed-in screens: downloaded with the signed-in frame (PERF-WEB-1). */
export const enApp = {
  appointments,
  clinic,
  documents,
  followUps,
  patients,
  queue,
  staff,
  visits,
} as const;
