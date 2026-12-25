type Pg = { code?: string; constraint_name?: string; constraint?: string; cause?: unknown };

/** Postgres error classes mapped here: unique, foreign-key and exclusion violation. */
const MAPPED = new Set(["23505", "23503", "23P01"]);

/** Nothing wrong with the request: trying again later may work. */
const UNAVAILABLE = new Set([
  // The time limits set in `db/tx-context.ts`: `statement_timeout` and `lock_timeout`.
  "57014",
  "55P03",
  // The server is shutting down, was stopped, is starting, or has no connection left.
  "57P01",
  "57P02",
  "57P03",
  "53300",
  // No connection, or it was lost (Node and the driver).
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EPIPE",
  "ETIMEDOUT",
  "CONNECT_TIMEOUT",
  "CONNECTION_CLOSED",
  "CONNECTION_DESTROYED",
  "CONNECTION_ENDED",
]);

/** The first error with one of these codes, looking through driver and ORM wrappers. */
function pgErrorOf(err: unknown, codes: ReadonlySet<string>): Pg | null {
  let e: unknown = err;
  for (let depth = 0; e && depth < 5; depth++) {
    const o = e as Pg;
    if (o.code && codes.has(o.code)) {
      return o;
    }
    e = o.cause;
  }
  return null;
}

/** The database could not be reached or did not answer in time. */
export const isDbUnavailable = (err: unknown): boolean => pgErrorOf(err, UNAVAILABLE) !== null;

/**
 * BE-ERR-2: turn a known constraint violation into its domain error. Use as
 * `throw mapDbError(err, { clinic_date_exceptions_clinic_id_date_key: () => new AppError(...) })`.
 * The platform services map to `PlatformError` the same way. Anything not listed comes back unchanged, so it still ends up as a 500.
 */
export function mapDbError(err: unknown, byConstraint: Record<string, () => Error>): unknown {
  const pg = pgErrorOf(err, MAPPED);
  const name = pg?.constraint_name ?? pg?.constraint;
  const make = name ? byConstraint[name] : undefined;
  return make ? make() : err;
}
