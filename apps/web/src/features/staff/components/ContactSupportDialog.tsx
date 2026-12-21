import { useTranslation } from "react-i18next";
import { SupportDialog } from "../../../components/SupportDialog";

/** Staff accounts are created by OneSwasth support (the CLI), so "Add" explains and shows how to reach them. */
export function ContactSupportDialog({
  kind,
  open,
  onOpenChange,
}: {
  kind: "doctor" | "receptionist";
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation("staff");
  return (
    <SupportDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t(`contactSupport.${kind}.title`)}
      subtitle={t(`contactSupport.${kind}.subtitle`)}
      doneLabel={t("contactSupport.done")}
    >
      {t(`contactSupport.${kind}.body`)}
    </SupportDialog>
  );
}
