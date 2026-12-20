import { NewPassword } from "@oneswasth/shared";
import { z } from "zod";
import { PlatformError } from "./platform.errors";

/** Operator-facing checks for platform inputs. The messages are what the CLI prints. */

const CLINIC_CODE = /^[a-z0-9][a-z0-9-]{2,31}$/;

/** Trimmed, 1..max characters. */
const name = (label: string, max = 120) =>
  z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 1 && v.length <= max, `${label} must be 1-${max} characters`);

/** Absent or empty is fine; anything else must be an email address. */
const optionalEmail = (message: string) =>
  z
    .string()
    .refine((v) => !v || z.email().safeParse(v).success, message)
    .optional();

export const ClinicInput = z.object({
  code: z
    .string()
    .regex(
      CLINIC_CODE,
      "Clinic code must be 3-32 chars: a-z, 0-9 and '-', starting with a letter or digit",
    ),
  name: name("Clinic name"),
  email: optionalEmail("Clinic email is not a valid address"),
  timezone: z.string().optional(),
});

export const UserInput = z.object({
  fullName: name("Full name"),
  email: optionalEmail("Email is not a valid address"),
  initialPassword: z
    .string()
    .refine(
      (v) => !v || NewPassword.safeParse(v).success,
      "initialPassword does not meet the password policy",
    )
    .optional(),
});

export const SuspensionReason = name("Suspension reason", 500);

/** Parses `value`, throwing `PlatformError("invalid", <first message>)`. */
export function parseInput<S extends z.ZodType>(schema: S, value: unknown): z.infer<S> {
  const r = schema.safeParse(value);
  if (!r.success) {
    throw new PlatformError("invalid", r.error.issues[0]?.message ?? "Invalid input");
  }
  return r.data;
}

/** An IANA timezone name the runtime knows. */
export function parseTimezone(value: string): string {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return value;
  } catch {
    throw new PlatformError("invalid", `"${value}" is not a valid IANA timezone`);
  }
}
