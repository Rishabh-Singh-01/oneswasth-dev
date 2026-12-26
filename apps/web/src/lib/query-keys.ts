/**
 * The setup checklist is read by the banner and the summary, and every setup change (in any
 * feature) must refresh it. Features share this one key family instead of importing each other.
 */
export const setupKeys = {
  all: ["setup"] as const,
  status: () => [...setupKeys.all, "status"] as const,
};

/**
 * An arrival or a finished consultation changes the queues, the appointments and the follow-ups
 * together, so a command on one of them reads the others again. A patient's visits say what each one
 * left behind, so the documents and the follow-ups refresh them.
 */
export const dayKeys = {
  queue: ["queue"] as const,
  appointments: ["appointments"] as const,
  followUps: ["follow-ups"] as const,
  visits: ["visits"] as const,
};
