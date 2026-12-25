import { en } from "./en";
import type { enApp } from "./en-app";

export const defaultNS = "common" as const;
export const fallbackLng = "en" as const;
export { Language, languages } from "../language";
export { en };

/** Every text, by namespace: the first download and what comes with the signed-in frame. */
export type Texts = typeof en & typeof enApp;

/** The rest of the English texts. No screen before sign-in uses them. */
export const loadAppEnglish = async () => (await import("./en-app")).enApp;

/** Hindi has the same keys as English (a test checks it) and is downloaded only when it is used. */
export const loadHindi = async () => (await import("./hi")).hi;
