import type { FieldIssue, ProblemCode } from "@oneswasth/shared";

/**
 * One row per `ProblemCode`: its HTTP status and English title (the web app shows its own i18n
 * message per code). A `Record` type, so a new code fails typecheck until it is listed here.
 */
export const PROBLEMS: Record<ProblemCode, { status: number; title: string }> = {
  validation_failed: { status: 400, title: "Validation failed" },
  not_found: { status: 404, title: "Not found" },
  unauthorized: { status: 401, title: "Unauthorized" },
  forbidden: { status: 403, title: "Forbidden" },
  clinic_inactive: { status: 403, title: "Clinic inactive" },
  password_change_required: { status: 403, title: "Password change required" },
  account_deactivated: { status: 403, title: "Account deactivated" },
  current_password_incorrect: { status: 400, title: "Current password incorrect" },
  weak_password: { status: 422, title: "Weak password" },
  stale_version: { status: 409, title: "Stale version" },
  invalid_transition: { status: 409, title: "Invalid transition" },
  doctor_unavailable: { status: 409, title: "Doctor unavailable" },
  duplicate_active_visit: { status: 409, title: "Duplicate active visit" },
  clinic_day_closed: { status: 409, title: "Clinic day closed" },
  possible_duplicate: { status: 409, title: "Possible duplicate" },
  receptionist_already_active: { status: 409, title: "Receptionist already active" },
  date_exception_exists: { status: 409, title: "Date exception exists" },
  slot_unavailable: { status: 409, title: "Slot unavailable" },
  upload_missing: { status: 409, title: "Upload missing" },
  file_invalid: { status: 400, title: "File invalid" },
  rate_limited: { status: 429, title: "Too many requests" },
  service_unavailable: { status: 503, title: "Service unavailable" },
  internal_error: { status: 500, title: "Internal error" },
};

/**
 * Throw from services/routes. The error plugin turns it into problem+json. The status comes from
 * `PROBLEMS`; `status` overrides it only for framework errors that carry their own (413, 415, ...).
 */
export class AppError extends Error {
  readonly status: number;
  readonly detail: string | undefined;
  /** The fields at fault, for `validation_failed`. */
  readonly errors: FieldIssue[] | undefined;

  constructor(
    readonly code: ProblemCode,
    opts: { detail?: string; status?: number; errors?: FieldIssue[] } = {},
  ) {
    super(opts.detail ?? code);
    this.name = "AppError";
    this.status = opts.status ?? PROBLEMS[code].status;
    this.detail = opts.detail;
    this.errors = opts.errors;
  }
}
