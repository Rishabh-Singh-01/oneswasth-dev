import { newId, type QueueBoard } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { Icon } from "../../../components/ui/icon";
import { useOffline } from "../../../lib/realtime";
import { showToast } from "../../../lib/toast";
import { whenSaved } from "../../../lib/when-saved";
import { useCloseDay } from "../api";
import { waitingCount } from "../board";

const OPEN_ICON = {
  waiting: "groups",
  consulting: "stethoscope",
  arrived: "how_to_reg",
  expected: "event_busy",
} as const;

/** Closes the clinic day. Open visits are named first, but never stop it. */
export function CloseDayButton({ board }: { board: QueueBoard }) {
  const { t } = useTranslation("queue");
  const close = useCloseDay();
  const offline = useOffline();
  // One id per opening of the dialog, so a retry does not close the day twice.
  const [id, setId] = useState<string | null>(null);
  const open = {
    arrived: board.arrived.length,
    waiting: waitingCount(board),
    consulting: board.doctors.filter((d) => d.consulting).length,
    expected: board.expected.length,
  };
  const left = (["waiting", "consulting", "arrived", "expected"] as const).filter(
    (key) => open[key] > 0,
  );
  const onClose = () => {
    close.reset();
    setId(null);
  };
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        leadingIcon="lock_clock"
        disabled={offline}
        onClick={() => setId(newId())}
      >
        {t("day.close")}
      </Button>
      <ConfirmDialog
        open={id !== null}
        onClose={onClose}
        title={t("day.closeTitle")}
        icon="lock_clock"
        tone="info"
        confirmLabel={t("day.confirm")}
        action={close}
        onConfirm={() =>
          id &&
          whenSaved(close.mutateAsync(id), () => {
            showToast({ message: t("toast.dayClosed") });
            onClose();
          })
        }
      >
        <p className="text-body-md text-on-surface-variant">{t("day.closeIntro")}</p>
        {left.length > 0 ? (
          <>
            <p className="text-label-sm text-on-surface-variant">{t("day.stillOpen")}</p>
            <ul className="flex flex-col gap-gutter-sm text-body-sm">
              {left.map((key) => (
                <li key={key} className="flex items-center gap-gutter-sm">
                  <Icon name={OPEN_ICON[key]} size="md" className="text-on-surface-variant" />
                  {t(`day.open.${key}`, { count: open[key] })}
                </li>
              ))}
            </ul>
            <Alert variant="info">{t("day.openHelp")}</Alert>
          </>
        ) : (
          <p className="text-body-sm">{t("day.nothingOpen")}</p>
        )}
      </ConfirmDialog>
    </>
  );
}
