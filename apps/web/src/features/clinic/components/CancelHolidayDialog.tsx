import type { DateException } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { formatClinicDateWithDay, formatClinicWeekday } from "../../../lib/format";
import { useCancelDateException } from "../api";

/** Confirm before a holiday or special day is cancelled. */
export function CancelHolidayDialog({
  exception,
  timezone,
  onClose,
}: {
  exception: DateException | null;
  timezone: string;
  onClose: () => void;
}) {
  const { t } = useTranslation("clinic");
  const cancel = useCancelDateException();
  return (
    <ConfirmDialog
      open={exception !== null}
      onClose={() => {
        cancel.reset();
        onClose();
      }}
      icon="warning"
      tone="warning"
      title={t("holidays.cancelTitle")}
      cancelLabel={t("holidays.keep")}
      confirmLabel={t("holidays.cancelConfirm")}
      destructive
      action={cancel}
      onConfirm={() => exception && cancel.mutate(exception.id, { onSuccess: onClose })}
    >
      {exception ? (
        <p className="text-body-md">
          {t("holidays.cancelBody", {
            date: formatClinicDateWithDay(exception.date, timezone),
            weekday: formatClinicWeekday(exception.date, timezone, "long"),
          })}
        </p>
      ) : null}
    </ConfirmDialog>
  );
}
