import { useTranslation } from "react-i18next";
import { Spinner } from "./ui/spinner";

export function FullPageSpinner() {
  const { t } = useTranslation("common");
  return (
    <div
      role="status"
      className="flex min-h-screen items-center justify-center gap-gutter-md text-on-surface-variant"
    >
      <Spinner />
      <span>{t("loading")}</span>
    </div>
  );
}
