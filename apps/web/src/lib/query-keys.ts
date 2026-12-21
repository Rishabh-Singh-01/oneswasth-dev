/**
 * The setup checklist is read by the banner and the summary, and every setup change (in any
 * feature) must refresh it. Features share this one key family instead of importing each other.
 */
export const setupKeys = {
  all: ["setup"] as const,
  status: () => [...setupKeys.all, "status"] as const,
};
