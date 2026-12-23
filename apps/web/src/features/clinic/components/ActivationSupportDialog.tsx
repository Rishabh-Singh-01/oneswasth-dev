import { useTranslation } from "react-i18next";
import { SupportDialog } from "../../../components/SupportDialog";
import { useClinic } from "../api";

/** Who to contact to get the clinic activated. */
export function ActivationSupportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation("clinic");
  const clinic = useClinic().data;
  return (
    <SupportDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("setup.support.title")}
      subtitle={t("setup.support.subtitle")}
      doneLabel={t("setup.support.done")}
    >
      {t("setup.support.body", { clinic: clinic?.name ?? "" })}
    </SupportDialog>
  );
}
