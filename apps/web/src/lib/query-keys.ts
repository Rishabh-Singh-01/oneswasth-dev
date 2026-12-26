/**
 * The setup checklist is read by the banner and the summary, and every setup change (in any
 * feature) must refresh it. Features share this one key family instead of importing each other.
 */
export const setupKeys = {
  all: ["setup"] as const,
  status: () => [...setupKeys.all, "status"] as const,
};

/**
 * An arrival or a finished consultation changes the queues and the appointments together, so a
 * command on one of them reads both again.
 */
export const dayKeys = {
  queue: ["queue"] as const,
  appointments: ["appointments"] as const,
};
