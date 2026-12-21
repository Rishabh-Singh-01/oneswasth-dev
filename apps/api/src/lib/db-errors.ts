import type { AppError } from "./errors";

type Pg = { code?: string; constraint_name?: string; constraint?: string; cause?: unknown };

/** Postgres error classes mapped here: unique violation and foreign-key violation. */
const MAPPED = new Set(["23505", "23503"]);

/** The constraint behind a 23505/23503, looking through driver and ORM wrappers; else `null`. */
function constraintOf(err: unknown): string | null {
  let e: unknown = err;
  for (let depth = 0; e && depth < 5; depth++) {
    const o = e as Pg;
    if (o.code && MAPPED.has(o.code)) {
      return o.constraint_name ?? o.constraint ?? null;
    }
    e = o.cause;
  }
  return null;
}

/**
 * BE-ERR-2: turn a known constraint violation into its domain error. Use as
 * `throw mapDbError(err, { clinic_date_exceptions_clinic_id_date_key: () => new AppError(...) })`.
 * Anything not listed comes back unchanged, so it still ends up as a 500.
 */
export function mapDbError(err: unknown, byConstraint: Record<string, () => AppError>): unknown {
  const name = constraintOf(err);
  const make = name ? byConstraint[name] : undefined;
  return make ? make() : err;
}
