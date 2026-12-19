import enAuth from "./locales/en/auth.json";
import enCommon from "./locales/en/common.json";
import enDev from "./locales/en/dev.json";
import enErrors from "./locales/en/errors.json";
import enNav from "./locales/en/nav.json";
import enProfile from "./locales/en/profile.json";
import hiAuth from "./locales/hi/auth.json";
import hiCommon from "./locales/hi/common.json";
import hiDev from "./locales/hi/dev.json";
import hiErrors from "./locales/hi/errors.json";
import hiNav from "./locales/hi/nav.json";
import hiProfile from "./locales/hi/profile.json";

export const defaultNS = "common" as const;
export const fallbackLng = "en" as const;
export { Language, languages } from "../language";

export const resources = {
  en: {
    auth: enAuth,
    common: enCommon,
    dev: enDev,
    errors: enErrors,
    nav: enNav,
    profile: enProfile,
  },
  hi: {
    auth: hiAuth,
    common: hiCommon,
    dev: hiDev,
    errors: hiErrors,
    nav: hiNav,
    profile: hiProfile,
  },
} as const;

/** Every namespace, derived from the resources so a new JSON file cannot be forgotten. */
export const namespaces = Object.keys(resources.en) as Array<keyof typeof resources.en>;
