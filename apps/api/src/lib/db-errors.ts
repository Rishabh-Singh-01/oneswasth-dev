type Pg = { code?: string; constraint_name?: string; constraint?: string; cause?: unknown };

/** Postgres error classes mapped here: unique, foreign-key and exclusion violation. */
const MAPPED = new Set(["23505", "23503", "23P01"]);

/** `query_canceled` (`statement_timeout`) and `lock_not_available` (`lock_timeout`). */
const TIMEOUTS = new Set(["57014", "55P03"]);

/** The first error with one of these SQLSTATEs, looking through driver and ORM wrappers. */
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

/** A time limit set in `db/tx-context.ts` ended the statement. */
export const isDbTimeout = (err: unknown): boolean => pgErrorOf(err, TIMEOUTS) !== null;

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
