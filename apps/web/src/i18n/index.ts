import {
  defaultNS,
  fallbackLng,
  type Language,
  languages,
  namespaces,
  resources,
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

export async function initI18n(lng: Language = initialLanguage()) {
  if (!i18n.isInitialized) {
    await i18n.use(initReactI18next).init({
      resources,
      lng,
      fallbackLng,
      defaultNS,
      ns: namespaces,
      interpolation: { escapeValue: false },
    });
  }
  document.documentElement.lang = i18n.language;
  return i18n;
}

/** Switches the UI language and remembers it on this device (the account copy is `useChangeLanguage`). */
export async function setLanguage(lng: Language) {
  try {
    localStorage.setItem(STORAGE_KEY, lng);
  } catch {
    // storage unavailable (private mode): language still switches for this session
  }
  document.documentElement.lang = lng;
  await i18n.changeLanguage(lng);
}

export { i18n };
