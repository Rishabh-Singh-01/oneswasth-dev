import {
  defaultNS,
  en,
  fallbackLng,
  type Language,
  languages,
  loadAppEnglish,
  loadHindi,
} from "@oneswasth/shared/i18n";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

const STORAGE_KEY = "oneswasth.lang";

const isLanguage = (v: string | null): v is Language => languages.some((l) => l === v);

function initialLanguage(): Language {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isLanguage(stored) ? stored : fallbackLng;
  } catch {
    return fallbackLng;
  }
}

function addTexts(lng: Language, texts: Record<string, object>) {
  for (const [ns, bundle] of Object.entries(texts)) {
    i18n.addResourceBundle(lng, ns, bundle);
  }
}

/** Downloads a language's texts if they are not here yet. The first English texts are built in. */
export async function loadLanguage(lng: Language): Promise<void> {
  if (lng === "hi" && !i18n.hasResourceBundle("hi", defaultNS)) {
    addTexts("hi", await loadHindi());
  }
}

/** The router starts loading the first page before `initI18n` runs, so its texts wait for that. */
const initialized = new Promise<void>((resolve) => {
  i18n.on("initialized", () => resolve());
});

/** The English texts of the signed-in screens: what they show, or fall back to (PERF-WEB-1). */
export async function loadAppTexts(): Promise<void> {
  // Downloaded meanwhile; a second call gets the same module.
  const [texts] = await Promise.all([loadAppEnglish(), initialized]);
  if (!i18n.hasResourceBundle("en", "queue")) {
    addTexts("en", texts);
  }
}

export async function initI18n(lng: Language = initialLanguage()) {
  if (!i18n.isInitialized) {
    await i18n.use(initReactI18next).init({
      resources: { en },
      lng: fallbackLng,
      fallbackLng,
      defaultNS,
      interpolation: { escapeValue: false },
    });
  }
  // If the texts cannot be downloaded the app still starts, in English.
  await loadLanguage(lng).then(
    () => i18n.changeLanguage(lng),
    () => undefined,
  );
  document.documentElement.lang = i18n.language;
  return i18n;
}

/** Switches the UI language and remembers it on this device (the account copy is `useChangeLanguage`). */
export async function setLanguage(lng: Language) {
  await loadLanguage(lng);
  try {
    localStorage.setItem(STORAGE_KEY, lng);
  } catch {
    // storage unavailable (private mode): language still switches for this session
  }
  document.documentElement.lang = lng;
  await i18n.changeLanguage(lng);
}

export { i18n };
