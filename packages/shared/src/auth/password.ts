import { z } from "zod";

/** UTF-8 byte length without TextEncoder (the shared package has no DOM or Node lib types). */
const utf8Bytes = (s: string): number => {
  let n = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0) ?? 0;
    n += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
  }
  return n;
};

/** 8–72 characters (72 bytes is bcrypt's limit), with at least one letter and one digit. */
export const NewPassword = z
  .string()
  .min(8)
  .max(72)
  .regex(/\p{L}/u)
  .regex(/\d/)
  .refine((s) => utf8Bytes(s) <= 72);
export type NewPassword = z.infer<typeof NewPassword>;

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
