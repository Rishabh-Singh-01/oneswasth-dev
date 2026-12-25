import type { QueueVisit } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { Button } from "../../../components/ui/button";
import { Icon } from "../../../components/ui/icon";
import { useLiveStatus } from "../../../lib/realtime";
import { showToast } from "../../../lib/toast";
import { useEndVisit } from "../api";

/** Mark completed outside the queue screens, where a click has no Undo: it asks first. */
export function CompleteVisitButton({
  visit,
  own,
  onSettled,
}: {
  visit: QueueVisit;
  /** The visit's doctor is asking, not reception. */
  own: boolean;
  /** After the API answered, also when it refused: what the page shows may be out of date. */
  onSettled: () => void;
}) {
  const { t } = useTranslation("queue");
  const [open, setOpen] = useState(false);
  const offline = useLiveStatus() === "offline";
  const end = useEndVisit();
  const name = visit.patient.fullName;
  const close = () => {
    setOpen(false);
    end.reset();
  };
  const complete = () => {
    const saved = end.mutateAsync({ visit, to: "completed" }).then(
      () => {
        setOpen(false);
        showToast({ message: t("toast.completed", { name }) });
      },
      () => undefined, // the dialog stays open and shows why
    );
    void saved.then(onSettled);
  };
  return (
    <>
      <Button variant="secondary" size="sm" disabled={offline} onClick={() => setOpen(true)}>
        <Icon name="check_circle" size="md" className="text-success" />
        {t("actions.complete")}
      </Button>
      <ConfirmDialog
        open={open}
        onClose={close}
        title={t("complete.title")}
        icon="check_circle"
        tone="success"
        confirmLabel={t("actions.complete")}
        action={end}
        onConfirm={complete}
      >
        <p>{t(own ? "complete.bodyOwn" : "complete.body", { name })}</p>
      </ConfirmDialog>
    </>
  );
}
