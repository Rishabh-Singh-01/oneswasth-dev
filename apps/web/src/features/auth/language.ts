import type { Language } from "@oneswasth/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { i18n, loadLanguage, setLanguage } from "../../i18n";
import { api, unwrap } from "../../lib/api/client";
import { useAuth } from "./auth-context";
import { ME_KEY } from "./query-keys";
import { useMe } from "./use-me";

/**
 * Changes the UI language. Signed in: save to the account first and switch only after the save
 * succeeded, so the screen never claims something that was not stored (invariant 17). Signed out
 * (login screens): just this device.
 */
export function useChangeLanguage() {
  const auth = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (lng: Language) => {
      await loadLanguage(lng); // before saving: a language that cannot be shown is not stored
      if (auth.status === "signedIn") {
        const me = await unwrap(api.PATCH("/v1/me", { body: { preferredLanguage: lng } }));
        queryClient.setQueryData(ME_KEY, me);
      }
      await setLanguage(lng);
    },
  });
}

/** When the profile loads, the account's language wins over what this device last used. */
export function useLanguageSync(): void {
  const preferred = useMe().data?.user.preferredLanguage;
  useEffect(() => {
    if (preferred && preferred !== i18n.language) {
      setLanguage(preferred).catch(() => undefined); // stays in the current language
    }
  }, [preferred]);
}
