import { CORRECTION_NOTE_MAX, newId, SuggestCorrectionRequest } from "@oneswasth/shared";
import { useState } from "react";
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
import { FieldShell } from "../../../components/ui/field";
import { Textarea } from "../../../components/ui/textarea";
import { errorKey } from "../../../lib/api/client";
import { useSuggestCorrection } from "../api";

function SuggestForm({ patientId, onDone }: { patientId: string; onDone: () => void }) {
  const { t } = useTranslation(["patients", "common", "errors"]);
  // One id per opening of the dialog, so a retry does not send the note twice.
  const [id] = useState(newId);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const suggest = useSuggestCorrection(patientId);
  const parsed = SuggestCorrectionRequest.safeParse({ id, note });
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (parsed.success && !suggest.isPending) {
          suggest.mutate(parsed.data, { onSuccess: onDone });
        }
      }}
    >
      <DialogBody className="flex flex-col gap-gutter-lg">
        {suggest.error ? <Alert variant="error">{t(errorKey(suggest.error))}</Alert> : null}
        <FieldShell
          label={t("patients:corrections.whatIsWrong")}
          required
          error={tried && !parsed.success ? t("patients:fieldErrors.note") : undefined}
        >
          {(a11y) => (
            <Textarea
              {...a11y}
              required
              maxLength={CORRECTION_NOTE_MAX}
              placeholder={t("patients:corrections.placeholder")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          )}
        </FieldShell>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onDone}>
          {t("common:cancel")}
        </Button>
        <Button type="submit" loading={suggest.isPending}>
          {t("patients:corrections.send")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** A doctor's free-text note to reception about a wrong detail. */
export function SuggestCorrectionDialog({
  patientId,
  open,
  onOpenChange,
}: {
  patientId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["patients", "common"]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader
          icon="flag"
          title={t("patients:corrections.dialogTitle")}
          description={t("patients:corrections.dialogHelp")}
          closeLabel={t("common:close")}
        />
        {/* Mounted only while open, so every opening starts with an empty note and a fresh id. */}
        {open ? <SuggestForm patientId={patientId} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}
