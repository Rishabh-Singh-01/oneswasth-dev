import { z } from "zod";

/** India only in the MVP: +91 followed by a 10-digit mobile starting 6-9. */
export const MobileE164 = z.string().regex(/^\+91[6-9]\d{9}$/);
export type MobileE164 = z.infer<typeof MobileE164>;

/** Staff sign in with a mobile number; Supabase Auth needs an email, so we derive one. */
export const LOGIN_EMAIL_DOMAIN = "users.oneswasth.internal";

const SUBSCRIBER = /^[6-9]\d{9}$/;

/**
 * Accepts `98765 43210`, `098765-43210`, `+91 98765 43210`, `919876543210`, `(+91) 9876543210`.
 * Returns E.164, or `null` when the input is not a valid Indian mobile number.
 */
export function normalizeIndianMobile(input: string): MobileE164 | null {
  const s = input.trim();
  const plus = /^\(?\s*\+/.test(s);
  const body = plus ? s.replace(/^\(?\s*\+/, "") : s;
  if (!/^[\d\s\-()]+$/.test(body)) {
    return null;
  }
  const digits = body.replace(/\D/g, "");
  let subscriber: string;
  if (plus) {
    if (!digits.startsWith("91")) {
      return null;
    }
    subscriber = digits.slice(2);
  } else if (digits.length === 12 && digits.startsWith("91")) {
    subscriber = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    subscriber = digits.slice(1);
  } else {
    subscriber = digits;
  }
  return SUBSCRIBER.test(subscriber) ? (`+91${subscriber}` as MobileE164) : null;
}

/** `+919876543210` → `919876543210@users.oneswasth.internal` (same in SPA, CLI and tests). */
export const loginEmailFor = (e164: MobileE164): string => `${e164.slice(1)}@${LOGIN_EMAIL_DOMAIN}`;

/** `+919876543210` → `+91 98765 43210`. */
export const formatIndianMobile = (e164: MobileE164): string =>
  `${e164.slice(0, 3)} ${e164.slice(3, 8)} ${e164.slice(8)}`;
