import enDev from "./locales/en/dev.json";
import hiDev from "./locales/hi/dev.json";

/** Texts of the dev-only component catalog, kept out of `resources` so users never download them. */
export const devResources = { en: enDev, hi: hiDev } as const;
