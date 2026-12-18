import type { ProblemCode } from "@oneswasth/shared";

/** Throw from services/routes. The error plugin turns it into problem+json. */
export class AppError extends Error {
  constructor(
    readonly code: ProblemCode,
    readonly status: number,
    readonly detail?: string,
  ) {
    super(detail ?? code);
    this.name = "AppError";
  }
}
