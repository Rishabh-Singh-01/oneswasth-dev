import { z } from "zod";
import { MobileE164 } from "../auth/mobile";
import { Role } from "../auth/roles";
import { Language } from "../language";

export const ClinicAccess = z.enum(["active", "inactive", "suspended"]);
export type ClinicAccess = z.infer<typeof ClinicAccess>;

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
