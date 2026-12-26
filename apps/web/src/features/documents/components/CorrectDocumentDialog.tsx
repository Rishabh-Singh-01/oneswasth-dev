import type { Document } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DialogForm } from "../../../components/DialogForm";
import { Dialog, DialogContent, DialogHeader } from "../../../components/ui/dialog";
import { showToast } from "../../../lib/toast";
import { whenSaved } from "../../../lib/when-saved";
import { useCorrectDocument } from "../api";
import { correctionOf, type DocumentOptions, draftOf, isDraftValid } from "../document-form";
import { useDocumentText } from "../use-document-text";
import { DocumentFields } from "./DocumentFields";

/** Its own visit is always among the choices, also when it is an old one. */
const withOwnVisit = ({ today, visits }: DocumentOptions, own: Document["visit"]) => ({
  today,
  visits: own && !visits.some((v) => v.id === own.id) ? [own, ...visits] : visits,
});

export function CorrectDocumentDialog({
  document,
  options,
  onClose,
}: {
  document: Document;
  options: DocumentOptions;
  onClose: () => void;
}) {
  const { t } = useTranslation(["documents", "common"]);
  const text = useDocumentText();
  const correct = useCorrectDocument();
  const [draft, setDraft] = useState(() => draftOf(document));
  const submit = () => {
    if (!isDraftValid(draft, options.today)) {
      return;
    }
    const body = correctionOf(document, draft);
    if (!body) {
      onClose();
      return;
    }
    whenSaved(correct.mutateAsync({ id: document.id, body }), (saved) => {
      showToast({ message: t("documents:toast.corrected", { title: text.title(saved) }) });
      onClose();
    });
  };
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader
          icon="edit"
          title={t("documents:correct.title")}
          description={t("documents:correct.help")}
          closeLabel={t("common:close")}
        />
        <DialogForm
          action={correct}
          onSubmit={submit}
          onCancel={onClose}
          submitLabel={t("documents:correct.submit")}
        >
          <DocumentFields
            draft={draft}
            onChange={(next) => setDraft((d) => ({ ...d, ...next }))}
            options={withOwnVisit(options, document.visit)}
            tried
          />
        </DialogForm>
      </DialogContent>
    </Dialog>
  );
}
