import { type ClinicDayClosure, newId, type QueueBoard } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { errorKey } from "../../../lib/api/client";
import { useLiveStatus } from "../../../lib/realtime";
import { showToast } from "../../../lib/toast";
import { useCloseDay, useReopenDay } from "../api";
import { waitingCount } from "../board";
import { useVisitText } from "../use-visit-text";
import { whenSaved } from "../when-saved";

/** Shown while the day is closed; one click opens it again. */
export function ClosedDayAlert({
  closure,
  canReopen,
}: {
  closure: ClinicDayClosure;
  /** Reception only. */
  canReopen: boolean;
}) {
  const { t } = useTranslation(["queue", "errors"]);
  const text = useVisitText();
  const reopen = useReopenDay();
  const offline = useLiveStatus() === "offline";
  return (
    <Alert
      variant="info"
      icon="event_available"
      title={t("queue:day.closedTitle", {
        time: text.time(closure.closedAt),
        name: closure.closedBy,
      })}
      action={
        canReopen ? (
          <Button
            size="sm"
            variant="secondary"
            loading={reopen.isPending}
            disabled={offline}
            onClick={() =>
              whenSaved(reopen.mutateAsync(closure.id), () =>
                showToast({ message: t("queue:toast.dayReopened") }),
              )
            }
          >
            {t("queue:day.reopen")}
          </Button>
        ) : undefined
      }
    >
      {reopen.error ? t(errorKey(reopen.error)) : t("queue:day.closedBody")}
    </Alert>
  );
}

/** Closes the clinic day. Open visits are named first, but never stop it. */
export function CloseDayButton({ board }: { board: QueueBoard }) {
  const { t } = useTranslation("queue");
  const close = useCloseDay();
  const offline = useLiveStatus() === "offline";
  // One id per opening of the dialog, so a retry does not close the day twice.
  const [id, setId] = useState<string | null>(null);
  const open = {
    arrived: board.arrived.length,
    waiting: waitingCount(board),
    consulting: board.doctors.filter((d) => d.consulting).length,
  };
  const left = (["consulting", "waiting", "arrived"] as const).filter((key) => open[key] > 0);
  const onClose = () => {
    close.reset();
    setId(null);
  };
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        leadingIcon="event_available"
        disabled={offline}
        onClick={() => setId(newId())}
      >
        {t("day.close")}
      </Button>
      <ConfirmDialog
        open={id !== null}
        onClose={onClose}
        title={t("day.closeTitle")}
        icon="event_available"
        tone={left.length > 0 ? "warning" : "info"}
        confirmLabel={t("day.close")}
        action={close}
        onConfirm={() =>
          id &&
          whenSaved(close.mutateAsync(id), () => {
            showToast({ message: t("toast.dayClosed") });
            onClose();
          })
        }
      >
        <p className="text-body-md">{t(left.length > 0 ? "day.openVisits" : "day.nothingOpen")}</p>
        {left.length > 0 ? (
          <ul className="flex list-disc flex-col gap-gutter-xs pl-gutter-xl text-body-md">
            {left.map((key) => (
              <li key={key}>{t(`day.left.${key}`, { count: open[key] })}</li>
            ))}
          </ul>
        ) : null}
        <p className="text-body-sm text-on-surface-variant">{t("day.closeHelp")}</p>
      </ConfirmDialog>
    </>
  );
}
