import { useTranslation } from "react-i18next";
import { Icon } from "../../../components/ui/icon";

/** Under a list: why a follow-up may complete without anybody touching it. */
export function FollowUpNote() {
  const { t } = useTranslation("followUps");
  return (
    <p className="flex items-center gap-1.5 border-t border-outline-variant px-gutter-xl py-gutter-md text-body-sm text-on-surface-variant">
      <Icon name="info" size="sm" />
      {t("note")}
    </p>
  );
}
