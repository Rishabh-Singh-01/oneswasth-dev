import { useTranslation } from "react-i18next";
import { Icon } from "./ui/icon";

export function FullPageSpinner() {
  const { t } = useTranslation("common");
  return (
    <div
      role="status"
      className="flex min-h-screen items-center justify-center gap-gutter-md text-on-surface-variant"
    >
      <Icon name="progress_activity" className="animate-spin" />
      <span>{t("loading")}</span>
    </div>
  );
}
