import { z } from "zod";

export const ProblemCode = z.enum([
  "validation_failed",
  "not_found",
  "unauthorized",
  "forbidden",
  "clinic_inactive",
  "password_change_required",
  "account_deactivated",
  "current_password_incorrect",
  "weak_password",
  "stale_version",
  "invalid_transition",
  "doctor_unavailable",
  "duplicate_active_visit",
  "clinic_day_closed",
  "possible_duplicate",
  "receptionist_already_active",
  "date_exception_exists",
  "slot_unavailable",
  "upload_missing",
  "file_invalid",
  "rate_limited",
  "service_unavailable",
  "internal_error",
]);
export type ProblemCode = z.infer<typeof ProblemCode>;

export const FieldIssue = z.object({
  path: z.string(),
  message: z.string(),
  code: z.string().optional(),
});
export type FieldIssue = z.infer<typeof FieldIssue>;

/** RFC 9457 problem details, plus our stable `code` and `requestId`. */
export const Problem = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  code: ProblemCode,
  detail: z.string().optional(),
  requestId: z.string(),
  errors: z.array(FieldIssue).optional(),
});
export type Problem = z.infer<typeof Problem>;
