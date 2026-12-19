import enCommon from "./locales/en/common.json";
import enErrors from "./locales/en/errors.json";
import hiCommon from "./locales/hi/common.json";
import hiErrors from "./locales/hi/errors.json";

export const defaultNS = "common" as const;
export const fallbackLng = "en" as const;
export const languages = ["en", "hi"] as const;
export type Language = (typeof languages)[number];

export const resources = {
  en: { common: enCommon, errors: enErrors },
  hi: { common: hiCommon, errors: hiErrors },
} as const;

/** Every namespace, derived from the resources so a new JSON file cannot be forgotten. */
export const namespaces = Object.keys(resources.en) as Array<keyof typeof resources.en>;
