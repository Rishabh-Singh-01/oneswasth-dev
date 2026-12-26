import type { defaultNS, Texts } from "@oneswasth/shared/i18n";
import type { devResources } from "@oneswasth/shared/i18n/dev";

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: typeof defaultNS;
    resources: Texts & { dev: (typeof devResources)["en"] };
  }
}
