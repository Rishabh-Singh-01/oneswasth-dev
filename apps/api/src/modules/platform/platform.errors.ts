/**
 * Errors from support tooling. They carry operator-facing messages (the CLI prints them), not
 * HTTP problem codes, because this module has no routes.
 */
export type PlatformErrorKind =
  | "invalid" // bad input
  | "not_found"
  | "conflict" // violates a rule or a unique constraint
  | "partial"; // the DB change committed but a follow-up step failed; re-run is safe

export class PlatformError extends Error {
  constructor(
    readonly kind: PlatformErrorKind,
    message: string,
    /** Machine-readable cause for callers that branch on it (the seed skips `mobile_registered`). */
    readonly reason?: "mobile_registered",
  ) {
    super(message);
    this.name = "PlatformError";
  }
}

/** The Postgres constraint name behind a unique violation (23505), looking through wrappers. */
function uniqueViolation(err: unknown): string | null {
  for (let e: unknown = err, depth = 0; e && depth < 5; depth++) {
    const o = e as {
      code?: string;
      constraint_name?: string;
      constraint?: string;
      cause?: unknown;
    };
    if (o.code === "23505") {
      return o.constraint_name ?? o.constraint ?? "unknown";
    }
    e = o.cause;
  }
  return null;
}

/**
 * Rethrows a unique violation as the `PlatformError` registered for its constraint name; any other
 * error is rethrown unchanged.
 */
export function rethrowUnique(
  err: unknown,
  byConstraint: Record<string, () => PlatformError>,
): never {
  const constraint = uniqueViolation(err);
  const make = constraint ? byConstraint[constraint] : undefined;
  throw make ? make() : err;
}
