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

export const UpdateMeRequest = z.object({ preferredLanguage: Language }).strict();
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
