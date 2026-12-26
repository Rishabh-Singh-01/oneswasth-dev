import { type Document, REASON_MAX } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DialogForm } from "../../../components/DialogForm";
import { Dialog, DialogContent, DialogHeader } from "../../../components/ui/dialog";
import { Field } from "../../../components/ui/field";
import { whenSaved } from "../../../lib/when-saved";
import { useMarkDocumentError } from "../api";
import { useDocumentText } from "../use-document-text";

export function MarkErrorDialog({
  document,
  onMarked,
  onClose,
}: {
  document: Document;
  onMarked: (saved: Document) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation(["documents", "common"]);
  const title = useDocumentText().title(document);
  const mark = useMarkDocumentError();
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const why = reason.trim();
  const submit = () => {
    setTried(true);
    if (why) {
      const body = { expectedVersion: document.version, reason: why };
      whenSaved(mark.mutateAsync({ id: document.id, body }), (saved) => {
        onMarked(saved);
        onClose();
      });
    }
  };
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader
          icon="block"
          tone="error"
          title={t("documents:markError.title", { title })}
          description={t("documents:markError.help")}
          closeLabel={t("common:close")}
        />
        <DialogForm
          action={mark}
          onSubmit={submit}
          onCancel={onClose}
          submitLabel={t("documents:markError.submit")}
          destructive
        >
          <Field
            label={t("documents:markError.reason")}
            required
            placeholder={t("documents:markError.reasonPlaceholder")}
            autoComplete="off"
            maxLength={REASON_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            error={tried && !why ? t("documents:markError.reasonRequired") : undefined}
          />
        </DialogForm>
      </DialogContent>
    </Dialog>
  );
}
