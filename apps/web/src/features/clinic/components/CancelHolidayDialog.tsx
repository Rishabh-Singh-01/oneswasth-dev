import type { DateException } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "../../../components/ui/dialog";
import { errorKey } from "../../../lib/api/client";
import { formatClinicDate } from "../../../lib/format";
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
  const { t } = useTranslation(["clinic", "common", "errors"]);
  const cancel = useCancelDateException();
  return (
    <Dialog
      open={exception !== null}
      onOpenChange={(open) => {
        if (!open) {
          cancel.reset();
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader title={t("clinic:holidays.cancelTitle")} closeLabel={t("common:close")} />
        <DialogBody className="flex flex-col gap-gutter-md">
          {exception ? (
            <p className="text-body-md">
              {t("clinic:holidays.cancelBody", {
                date: formatClinicDate(exception.date, timezone),
              })}
            </p>
          ) : null}
          {cancel.error ? <Alert variant="error">{t(errorKey(cancel.error))}</Alert> : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            {t("clinic:holidays.keep")}
          </Button>
          <Button
            variant="destructive"
            disabled={cancel.isPending}
            onClick={() => exception && cancel.mutate(exception.id, { onSuccess: onClose })}
          >
            {t("clinic:holidays.cancelConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
