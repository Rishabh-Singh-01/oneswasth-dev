/** The shared schemas' refine messages, as `clinic:validation.*` keys. */
const VALIDATION = {
  end_before_start: "clinic:validation.end_before_start",
  overlap: "clinic:validation.overlap",
  too_many_blocks: "clinic:validation.too_many_blocks",
  time_step: "clinic:validation.time_step",
  invalid_date: "clinic:validation.invalid_date",
  times_required: "clinic:validation.times_required",
  times_not_allowed: "clinic:validation.times_not_allowed",
  empty_update: "clinic:validation.empty_update",
} as const;

/** What to tell the user about one field that failed the shared schema, by the field's name. */
const FIELD = {
  name: "clinic:fieldErrors.name",
  address: "clinic:fieldErrors.address",
  city: "clinic:fieldErrors.city",
  primaryPhoneE164: "clinic:fieldErrors.primaryPhoneE164",
  receptionPhoneE164: "clinic:fieldErrors.receptionPhoneE164",
  whatsappNumberE164: "clinic:fieldErrors.whatsappNumberE164",
  email: "clinic:fieldErrors.email",
  locationUrl: "clinic:fieldErrors.locationUrl",
  specialization: "clinic:fieldErrors.specialization",
  registrationNumber: "clinic:fieldErrors.registrationNumber",
  room: "clinic:fieldErrors.room",
  fullName: "clinic:fieldErrors.fullName",
} as const;

/** The message for a rule that is not tied to one field (a schedule row, a date). */
export function validationKey(message: string | undefined) {
  return VALIDATION[message as keyof typeof VALIDATION] ?? "clinic:validation.invalid";
}

/** The message under a form field: a named rule if the schema gave one, else the field's own hint. */
export function fieldErrorKey(field: string, message: string | undefined) {
  return (
    VALIDATION[message as keyof typeof VALIDATION] ??
    FIELD[field as keyof typeof FIELD] ??
    "clinic:validation.invalid"
  );
}
