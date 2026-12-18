import { z } from "zod";

export const ProblemCode = z.enum([
  "validation_failed",
  "not_found",
  "unauthorized",
  "forbidden",
  "clinic_inactive",
  "password_change_required",
  "stale_version",
  "invalid_transition",
  "doctor_unavailable",
  "duplicate_active_visit",
  "rate_limited",
  "internal_error",
]);
export type ProblemCode = z.infer<typeof ProblemCode>;

export const FieldIssueSchema = z.object({
  path: z.string(),
  message: z.string(),
  code: z.string().optional(),
});
export type FieldIssue = z.infer<typeof FieldIssueSchema>;

/** RFC 9457 problem details, plus our stable `code` and `requestId`. */
export const ProblemSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  code: ProblemCode,
  detail: z.string().optional(),
  requestId: z.string(),
  errors: z.array(FieldIssueSchema).optional(),
});
export type Problem = z.infer<typeof ProblemSchema>;
