import { z } from "zod";

/** India only in the MVP: +91 followed by a 10-digit mobile starting 6-9. */
export const MobileE164 = z.string().regex(/^\+91[6-9]\d{9}$/);
export type MobileE164 = z.infer<typeof MobileE164>;

/** Staff sign in with a mobile number; Supabase Auth needs an email, so we derive one. */
export const LOGIN_EMAIL_DOMAIN = "users.oneswasth.internal";

const SUBSCRIBER = /^[6-9]\d{9}$/;

/** The 10 digits after the country code, or `null` when the input is not shaped like an Indian number. */
function subscriberOf(input: string): string | null {
  const s = input.trim();
  const plus = /^\(?\s*\+/.test(s);
  const body = plus ? s.replace(/^\(?\s*\+/, "") : s;
  if (!/^[\d\s\-()]+$/.test(body)) {
    return null;
  }
  const digits = body.replace(/\D/g, "");
  if (plus) {
    return digits.startsWith("91") ? digits.slice(2) : null;
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

/**
 * Accepts `98765 43210`, `098765-43210`, `+91 98765 43210`, `919876543210`, `(+91) 9876543210`.
 * Returns E.164, or `null` when the input is not a valid Indian mobile number.
 */
export function normalizeIndianMobile(input: string): MobileE164 | null {
  const subscriber = subscriberOf(input);
  return subscriber && SUBSCRIBER.test(subscriber) ? (`+91${subscriber}` as MobileE164) : null;
}

/** `+919876543210` → `919876543210@users.oneswasth.internal` (same in SPA, CLI and tests). */
export const loginEmailFor = (e164: MobileE164): string => `${e164.slice(1)}@${LOGIN_EMAIL_DOMAIN}`;

/** `+919876543210` → `+91 98765 43210`. */
export const formatIndianMobile = (e164: MobileE164): string =>
  `${e164.slice(0, 3)} ${e164.slice(3, 8)} ${e164.slice(8)}`;

/** Any Indian number: a mobile, or a landline with its STD code (10 digits after +91, first digit 1-9). */
export const IndianPhoneE164 = z.string().regex(/^\+91[1-9]\d{9}$/);
export type IndianPhoneE164 = z.infer<typeof IndianPhoneE164>;

const PHONE_SUBSCRIBER = /^[1-9]\d{9}$/;

/**
 * Same accepted shapes as `normalizeIndianMobile`, but landlines (STD code + number) are allowed
 * too, e.g. `011 2345 6789` or `+91 22 2345 6789`. Returns E.164 or `null`.
 */
export function normalizeIndianPhone(input: string): IndianPhoneE164 | null {
  const subscriber = subscriberOf(input);
  return subscriber && PHONE_SUBSCRIBER.test(subscriber)
    ? (`+91${subscriber}` as IndianPhoneE164)
    : null;
}

/** `+911123456789` → `+91 11234 56789` (the same grouping as mobiles). */
export const formatIndianPhone = (e164: IndianPhoneE164): string =>
  `${e164.slice(0, 3)} ${e164.slice(3, 8)} ${e164.slice(8)}`;
