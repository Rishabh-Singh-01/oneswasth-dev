import { useTranslation } from "react-i18next";
import { LogoMark } from "./LogoMark";

/** The OneSwasth mark and wordmark (from the auth wireframes). */
export function Logo() {
  const { t } = useTranslation("common");
  return (
    <div className="flex items-center gap-gutter-sm">
      <LogoMark className="size-6 shrink-0" />
      <span className="font-headline text-headline-md text-primary">{t("app.name")}</span>
    </div>
  );
}
