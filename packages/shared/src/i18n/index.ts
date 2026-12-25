import { en } from "./en";

export const defaultNS = "common" as const;
export const fallbackLng = "en" as const;
export { Language, languages } from "../language";
export { en };

/** Hindi has the same keys as English (a test checks it) and is downloaded only when it is used. */
export const loadHindi = async () => (await import("./hi")).hi;

/** Every namespace, derived from the texts so a new JSON file cannot be forgotten. */
export const namespaces = Object.keys(en) as Array<keyof typeof en>;
