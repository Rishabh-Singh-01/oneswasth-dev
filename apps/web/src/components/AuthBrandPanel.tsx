import { useTranslation } from "react-i18next";
import { BrandPanel } from "./layout/BrandPanel";
import { QueuePreview } from "./QueuePreview";

const LOGIN_ITEMS = [
  { key: "queue", icon: "format_list_numbered" },
  { key: "history", icon: "folder_shared" },
  { key: "roles", icon: "verified_user" },
] as const;

const INACTIVE_ITEMS = [
  { key: "account", icon: "verified_user" },
  { key: "restore", icon: "autorenew" },
] as const;

/** The brand panel shared by the auth screens, with copy from `auth:brand.*`. */
export function AuthBrandPanel({ variant }: { variant: "login" | "inactive" }) {
  const { t } = useTranslation(["auth", "common"]);
  if (variant === "inactive") {
    return (
      <BrandPanel
        name={t("common:app.name")}
        chip={t("auth:brand.inactive.chip")}
        eyebrow={t("auth:brand.inactive.eyebrow")}
        headline={t("auth:brand.inactive.headline")}
        body={t("auth:brand.inactive.body")}
        items={INACTIVE_ITEMS.map(({ key, icon }) => ({
          icon,
          title: t(`auth:brand.inactive.items.${key}.title`),
          body: t(`auth:brand.inactive.items.${key}.body`),
        }))}
        footer={{ icon: "support_agent", label: t("auth:brand.inactive.footer") }}
      />
    );
  }
  return (
    <BrandPanel
      name={t("common:app.name")}
      chip={t("auth:brand.chip")}
      eyebrow={t("auth:brand.eyebrow")}
      headline={t("auth:brand.headline")}
      body={t("auth:brand.body")}
      preview={<QueuePreview />}
      items={LOGIN_ITEMS.map(({ key, icon }) => ({
        icon,
        title: t(`auth:brand.items.${key}.title`),
        body: t(`auth:brand.items.${key}.body`),
      }))}
      footer={{ icon: "lock", label: t("auth:brand.footer") }}
    />
  );
}
