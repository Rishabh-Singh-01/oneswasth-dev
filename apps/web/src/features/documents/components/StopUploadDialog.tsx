import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../components/ConfirmDialog";

const NO_REQUEST = { isPending: false, error: null };

/** Asks before files that are on their way are given up. */
export function StopUploadDialog({
  open,
  onKeep,
  onStop,
}: {
  open: boolean;
  onKeep: () => void;
  onStop: () => void;
}) {
  const { t } = useTranslation("documents");
  return (
    <ConfirmDialog
      open={open}
      onClose={onKeep}
      title={t("stop.title")}
      icon="upload_file"
      tone="warning"
      confirmLabel={t("stop.stop")}
      cancelLabel={t("stop.keep")}
      destructive
      action={NO_REQUEST}
      onConfirm={onStop}
    >
      <p>{t("stop.body")}</p>
    </ConfirmDialog>
  );
}
