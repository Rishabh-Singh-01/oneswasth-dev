import { stdSerializers } from "pino";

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
  "*.patientName",
  "*.nameSearch",
  "*.doctorName",
  "*.suggestedBy",
  "*.registeredBy",
  "*.assignedDoctorName",
  "*.actorName",
  "*.uploadedBy",
  "*.by",
  "*.closedBy",
  "*.dob",
  "*.mobile",
  "*.mobileE164",
  "*.mobileNumber",
  "*.email",
  "*.address",
  "*.primaryPhoneE164",
  "*.receptionPhoneE164",
  "*.whatsappNumberE164",
  "*.note",
  "*.notes",
  "*.body",
  "*.notePreview",
  "*.preview",
  "*.reason",
  "*.cancelReason",
  "*.instructions",
  "*.title",
  "*.fromTitle",
  "*.toTitle",
  "*.errorReason",
  "*.storagePath",
  "*.signedUrl",
  "*.additionalContact",
  "*.query",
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

type DbErrorLike = Error & {
  query?: unknown;
  params?: unknown;
  severity?: unknown;
  code?: unknown;
  constraint_name?: unknown;
  table_name?: unknown;
};

/** Drizzle's failed query (its message lists the parameters) or a Postgres error (row values). */
const isDbError = (e: DbErrorLike): boolean =>
  ("query" in e && "params" in e) || ("severity" in e && "code" in e);

/** The stack without the message, which is where the values are. */
const framesOf = (e: Error): string =>
  (e.stack ?? "")
    .split("\n")
    .filter((line) => /^\s+at /.test(line))
    .join("\n");

/**
 * Database errors carry the values of the query (names, mobiles) in their message, `params` and
 * `detail`, where path redaction cannot reach. Such an error is logged as the SQL text (it has
 * placeholders only), the Postgres code, table and constraint, and the stack frames.
 */
function serializeErr(err: Error) {
  const chain: DbErrorLike[] = [];
  for (let e: unknown = err; e instanceof Error && chain.length < 5; e = e.cause) {
    chain.push(e);
  }
  if (!chain.some(isDbError)) {
    return stdSerializers.err(err);
  }
  const pg = chain.find((e) => "severity" in e);
  const failed = chain.find((e) => typeof e.query === "string");
  return {
    type: "DatabaseError",
    message: "database error (values withheld)",
    stack: framesOf(err),
    sql: failed?.query,
    code: pg?.code ?? chain.find((e) => e.code)?.code,
    table: pg?.table_name,
    constraint: pg?.constraint_name,
  };
}

export function loggerOptions(level: string) {
  return {
    level,
    redact: { paths: redactPaths, censor: "[redacted]" },
    serializers: { req: serializeReq, err: serializeErr },
  };
}
