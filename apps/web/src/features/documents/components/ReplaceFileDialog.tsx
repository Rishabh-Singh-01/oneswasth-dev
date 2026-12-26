import type { Document } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DialogForm } from "../../../components/DialogForm";
import { Dialog, DialogContent, DialogHeader } from "../../../components/ui/dialog";
import { showToast } from "../../../lib/toast";
import { whenSaved } from "../../../lib/when-saved";
import { useDocumentText } from "../use-document-text";
import { useReplaceFile } from "../use-replace-file";
import { DocumentDrop } from "./DocumentDrop";

/** Puts a better photo in place of the current file, which is kept. */
export function ReplaceFileDialog({
  document,
  onClose,
}: {
  document: Document;
  onClose: () => void;
}) {
  const { t } = useTranslation(["documents", "common"]);
  const title = useDocumentText().title(document);
  const replace = useReplaceFile();
  const [file, setFile] = useState<File>();
  const [tried, setTried] = useState(false);
  const submit = () => {
    setTried(true);
    if (file) {
      whenSaved(replace.mutateAsync({ document, file }), () => {
        showToast({ message: t("documents:toast.replaced", { title }) });
        onClose();
      });
    }
  };
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader
          icon="swap_horiz"
          title={t("documents:replace.title", { title })}
          description={t("documents:replace.help")}
          closeLabel={t("common:close")}
        />
        <DialogForm
          action={replace}
          onSubmit={submit}
          onCancel={onClose}
          submitLabel={t("documents:replace.submit")}
        >
          <DocumentDrop
            disabled={replace.isPending}
            onFiles={([chosen]) => setFile(chosen)}
            error={tried && !file ? t("documents:drop.required") : undefined}
          />
          {file ? <p className="truncate text-body-sm font-medium">{file.name}</p> : null}
        </DialogForm>
      </DialogContent>
    </Dialog>
  );
}
