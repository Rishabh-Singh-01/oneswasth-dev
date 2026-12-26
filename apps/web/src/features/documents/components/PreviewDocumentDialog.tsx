import {
  type Document,
  type DocumentDetail,
  type DocumentFile,
  formatVisitNumber,
} from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogHeader } from "../../../components/ui/dialog";
import { useDocument } from "../api";
import type { DocumentActions } from "../use-document-actions";
import { useDocumentText } from "../use-document-text";
import { DocumentFileView } from "./DocumentFileView";
import { DocumentHistory } from "./DocumentHistory";
import { DocumentVersions } from "./DocumentVersions";

function Preview({
  document,
  shown,
  onShow,
}: {
  document: DocumentDetail;
  shown: DocumentFile;
  onShow: (fileId: string) => void;
}) {
  const { t } = useTranslation("documents");
  const text = useDocumentText();
  const { files, events } = document;
  if (document.error) {
    return (
      <DialogBody className="pb-gutter-xl">
        <Alert variant="warning">{t("preview.inError")}</Alert>
      </DialogBody>
    );
  }
  return (
    <DialogBody className="flex flex-col gap-gutter-xl pb-gutter-xl">
      <DocumentFileView
        key={shown.id}
        documentId={document.id}
        file={shown}
        title={text.title(document)}
      />
      {files.length > 1 ? (
        <DocumentVersions files={files} shownId={shown.id} onShow={onShow} />
      ) : null}
      {events.length > 0 ? <DocumentHistory events={events} /> : null}
    </DialogBody>
  );
}

/** The file of a document, its earlier files and what was changed on it. */
export function PreviewDocumentDialog({
  document,
  actions,
  onClose,
}: {
  document: Document;
  actions: DocumentActions;
  onClose: () => void;
}) {
  const { t } = useTranslation(["documents", "common"]);
  const text = useDocumentText();
  const query = useDocument(document.id);
  // Until someone picks an earlier one, the current file: also when it is replaced meanwhile.
  const [picked, setPicked] = useState<string>();
  const current = query.data ?? document;
  const file = query.data?.files.find((f) => f.id === picked) ?? current.file;
  const facts = [
    t(`documents:type.${current.type}`),
    current.visit ? formatVisitNumber(current.visit.visitNumber) : t("documents:row.notLinked"),
    text.dated(current),
  ];
  const download = (
    <Button
      variant="ghost"
      size="sm"
      leadingIcon="download"
      disabled={actions.offline}
      onClick={() => actions.download(current, file.id)}
    >
      {t("documents:actions.download")}
    </Button>
  );
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="max-w-180">
        <DialogHeader
          title={text.title(current)}
          description={facts.join(" · ")}
          actions={current.error ? null : download}
          closeLabel={t("common:close")}
        />
        <QueryState query={query} keepData>
          {(detail) => <Preview document={detail} shown={file} onShow={setPicked} />}
        </QueryState>
      </DialogContent>
    </Dialog>
  );
}
