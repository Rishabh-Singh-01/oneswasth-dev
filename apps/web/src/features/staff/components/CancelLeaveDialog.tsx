import type { DoctorDateException } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { dayLabel } from "../../../components/special-days/special-day";
import { useCancelLeave } from "../api";

/** Confirm before a day of leave or special hours is cancelled. */
export function CancelLeaveDialog({
  doctorId,
  exception,
  onClose,
}: {
  doctorId: string;
  exception: DoctorDateException | null;
  onClose: () => void;
}) {
  const { t } = useTranslation("staff");
  const cancel = useCancelLeave(doctorId);
  return (
    <ConfirmDialog
      open={exception !== null}
      onClose={() => {
        cancel.reset();
        onClose();
      }}
      icon="warning"
      tone="warning"
      title={t("leave.cancelTitle")}
      cancelLabel={t("leave.keep")}
      confirmLabel={t("leave.cancelConfirm")}
      destructive
      action={cancel}
      onConfirm={() => exception && cancel.mutate(exception.id, { onSuccess: onClose })}
    >
      {exception ? (
        <p className="text-body-md">{t("leave.cancelBody", { date: dayLabel(exception.date) })}</p>
      ) : null}
    </ConfirmDialog>
  );
}
