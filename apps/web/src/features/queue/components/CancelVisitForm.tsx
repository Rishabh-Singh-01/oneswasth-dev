import { type QueueVisit, REASON_MAX } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { DialogBody, DialogFooter } from "../../../components/ui/dialog";
import { Field } from "../../../components/ui/field";
import { errorKey } from "../../../lib/api/client";
import { useCancelVisit } from "../api";
import { whenSaved } from "../when-saved";

export function CancelVisitForm({
  visit,
  onCancelled,
  onDone,
}: {
  visit: QueueVisit;
  onCancelled: (visit: QueueVisit) => void;
  onDone: () => void;
}) {
  const { t } = useTranslation(["queue", "common", "errors"]);
  const cancel = useCancelVisit();
  const [reason, setReason] = useState("");
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (cancel.isPending) {
          return;
        }
        const why = reason.trim();
        const body = { expectedVersion: visit.version, ...(why ? { reason: why } : {}) };
        whenSaved(cancel.mutateAsync({ visitId: visit.id, body }), (cancelled) => {
          onCancelled(cancelled);
          onDone();
        });
      }}
    >
      <DialogBody className="flex flex-col gap-gutter-lg">
        {cancel.error ? <Alert variant="error">{t(errorKey(cancel.error))}</Alert> : null}
        <Field
          label={t("queue:cancel.reason")}
          optionalLabel={t("common:optional")}
          placeholder={t("queue:cancel.reasonPlaceholder")}
          autoComplete="off"
          maxLength={REASON_MAX}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onDone}>
          {t("queue:cancel.keep")}
        </Button>
        <Button type="submit" variant="destructive" loading={cancel.isPending}>
          {t("queue:cancel.confirm")}
        </Button>
      </DialogFooter>
    </form>
  );
}
