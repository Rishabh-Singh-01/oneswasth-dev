/**
 * No PHI in logs. Redaction is a safety net, not a licence to log bodies: pino's `*.field` paths
 * reach ONE level deep only, so a nested `{ patient: { visit: { notes } } }` is not covered.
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

/**
 * Request log line: method, path WITHOUT the query string (a search such as `?q=<name or mobile>`
 * is PHI), and the client address. Fastify adds the request id (`reqId`) itself.
 */
const serializeReq = (req: { method?: string; url?: string; ip?: string }) => ({
  method: req.method,
  url: (req.url ?? "").split("?")[0],
  remoteAddress: req.ip,
});

export function loggerOptions(level: string) {
  return {
    level,
    redact: { paths: redactPaths, censor: "[redacted]" },
    serializers: { req: serializeReq },
  };
}
