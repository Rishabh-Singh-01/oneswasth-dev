import { z } from "zod";
import { NewPassword } from "../auth/password";
import { Role } from "../auth/roles";
import { MobileE164 } from "../domain/phone";
import type { SubscriptionStatus } from "../domain/status";
import { Language } from "../language";

export const ClinicAccess = z.enum(["active", "inactive", "suspended"]);
export type ClinicAccess = z.infer<typeof ClinicAccess>;

/** What the pipeline and the CLI show for a clinic: suspension wins over the subscription. */
export const clinicAccessOf = (c: {
  subscriptionStatus: SubscriptionStatus;
  suspendedAt: Date | null;
}): ClinicAccess => {
  if (c.suspendedAt) {
    return "suspended";
  }
  return c.subscriptionStatus === "active" ? "active" : "inactive";
};

export const MeResponse = z.object({
  user: z.object({
    id: z.uuid(),
    fullName: z.string(),
    mobileE164: MobileE164,
    email: z.string().optional(),
    preferredLanguage: Language,
    mustChangePassword: z.boolean(),
  }),
  roles: z.array(Role),
  clinic: z.object({
    id: z.uuid(),
    code: z.string(),
    name: z.string(),
    timezone: z.string(),
    access: ClinicAccess,
  }),
});
export type MeResponse = z.infer<typeof MeResponse>;

/**
 * Own profile, at least one field. The mobile number is the login id, so changing it is a CLI job.
 * Name and email are edited here; staff never edit each other's.
 */
export const UpdateMeRequest = z
  .strictObject({
    preferredLanguage: Language.optional(),
    fullName: z.string().trim().min(1).max(120).optional(),
    email: z.string().trim().max(254).pipe(z.email()).optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "empty_update" });
export type UpdateMeRequest = z.infer<typeof UpdateMeRequest>;

export const ChangePasswordRequest = z
  .strictObject({
    currentPassword: z.string().min(1).max(72),
    newPassword: NewPassword,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    path: ["newPassword"],
    message: "same_password",
  });
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequest>;
