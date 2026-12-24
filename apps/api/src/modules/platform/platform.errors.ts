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

export const receptionistTaken = (code: string, article: "an" | "another" = "an") =>
  new PlatformError("conflict", `Clinic "${code}" already has ${article} active receptionist`);
