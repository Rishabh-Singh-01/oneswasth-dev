import { type Document, type DocumentDetail, formatVisitNumber } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "../../../components/ui/dialog";
import { useDocument } from "../api";
import type { DocumentActions } from "../use-document-actions";
import { useDocumentText } from "../use-document-text";
import { DocumentFileView } from "./DocumentFileView";
import { DocumentHistory } from "./DocumentHistory";
import { DocumentVersions } from "./DocumentVersions";

function Preview({ document, actions }: { document: DocumentDetail; actions: DocumentActions }) {
  const { t } = useTranslation("documents");
  const text = useDocumentText();
  // Until someone picks an earlier one, the current file: also when it is replaced meanwhile.
  const [picked, setPicked] = useState<string>();
  const { files, events } = document;
  const shown = files.find((f) => f.id === picked) ?? document.file;
  if (document.error) {
    return (
      <DialogBody className="pb-gutter-xl">
        <Alert variant="warning">{t("preview.inError")}</Alert>
      </DialogBody>
    );
  }
  return (
    <>
      <DialogBody className="flex flex-col gap-gutter-xl">
        <DocumentFileView
          key={shown.id}
          documentId={document.id}
          file={shown}
          title={text.title(document)}
        />
        {files.length > 1 ? (
          <DocumentVersions files={files} shownId={shown.id} onShow={setPicked} />
        ) : null}
        {events.length > 0 ? <DocumentHistory events={events} /> : null}
      </DialogBody>
      <DialogFooter>
        <Button
          variant="secondary"
          leadingIcon="download"
          disabled={actions.offline}
          onClick={() => actions.download(document, shown.id)}
        >
          {t("actions.download")}
        </Button>
      </DialogFooter>
    </>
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
  const shown = query.data ?? document;
  const facts = [
    t(`documents:type.${shown.type}`),
    shown.visit ? formatVisitNumber(shown.visit.visitNumber) : t("documents:row.notLinked"),
    text.dated(shown),
  ];
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="max-w-3xl">
        <DialogHeader
          title={text.title(shown)}
          description={facts.join(" · ")}
          closeLabel={t("common:close")}
        />
        <QueryState query={query} keepData>
          {(detail) => <Preview document={detail} actions={actions} />}
        </QueryState>
      </DialogContent>
    </Dialog>
  );
}
