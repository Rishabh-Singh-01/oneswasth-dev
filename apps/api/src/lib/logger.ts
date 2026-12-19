/**
 * No PHI in logs. Redaction is a safety net, not a licence to log bodies.
 * Extend `paths` per module when a module adds PHI-bearing fields (names, mobile, notes, ...).
 */
const redactPaths = [
  "req.headers.authorization",
  "req.headers.cookie",
  'res.headers["set-cookie"]',
  "*.fullName",
  "*.mobile",
  "*.mobileNumber",
  "*.notes",
  "*.password",
  "*.currentPassword",
  "*.newPassword",
];

export function loggerOptions(level: string) {
  return { level, redact: { paths: redactPaths, censor: "[redacted]" } };
}
