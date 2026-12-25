import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { useUnsavedGuard } from "../../../lib/use-unsaved-guard";

const NO_REQUEST = { isPending: false, error: null };

/** Asks before a note that is not saved is left behind. */
export function LeaveDialog({ dirty }: { dirty: boolean }) {
  const { t } = useTranslation("visits");
  const blocker = useUnsavedGuard(dirty);
  return (
    <ConfirmDialog
      open={blocker.state === "blocked"}
      onClose={() => blocker.reset?.()}
      title={t("leave.title")}
      icon="edit_note"
      tone="warning"
      confirmLabel={t("leave.leave")}
      cancelLabel={t("leave.stay")}
      destructive
      action={NO_REQUEST}
      onConfirm={() => blocker.proceed?.()}
    >
      <p>{t("leave.body")}</p>
    </ConfirmDialog>
  );
}
