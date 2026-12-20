/** The shared schemas' refine messages, as `clinic:validation.*` keys; anything else reads "check this value". */
const KEYS = {
  end_before_start: "clinic:validation.end_before_start",
  overlap: "clinic:validation.overlap",
  too_many_blocks: "clinic:validation.too_many_blocks",
  time_step: "clinic:validation.time_step",
  invalid_date: "clinic:validation.invalid_date",
  times_required: "clinic:validation.times_required",
  times_not_allowed: "clinic:validation.times_not_allowed",
  empty_update: "clinic:validation.empty_update",
} as const;

export function validationKey(message: string | undefined) {
  return KEYS[message as keyof typeof KEYS] ?? "clinic:validation.invalid";
}
