import type { Document } from "@oneswasth/shared";
import { type ReactNode, useState } from "react";
import type { DocumentOptions } from "../document-form";
import { type DocumentActions, useDocumentActions } from "../use-document-actions";
import { CorrectDocumentDialog } from "./CorrectDocumentDialog";
import { MarkErrorDialog } from "./MarkErrorDialog";
import { PreviewDocumentDialog } from "./PreviewDocumentDialog";
import { ReplaceFileDialog } from "./ReplaceFileDialog";

type DialogKind = "preview" | "correct" | "replace" | "error";
export type OpenDocumentDialog = (kind: DialogKind, document: Document) => void;

/** A list of documents and the dialogs its rows open. */
export function WithDocumentDialogs({
  documents,
  options,
  children,
}: {
  documents: readonly Document[];
  /** Correcting waits for these. */
  options: DocumentOptions | undefined;
  children: (open: OpenDocumentDialog, actions: DocumentActions) => ReactNode;
}) {
  const actions = useDocumentActions();
  const [picked, setPicked] = useState<{ kind: DialogKind; document: Document }>();
  const close = () => setPicked(undefined);
  const kind = picked?.kind;
  // The newest version, so that trying again after "changed by someone else" can work.
  const document = documents.find((d) => d.id === picked?.document.id) ?? picked?.document;
  return (
    <>
      {children((next, d) => setPicked({ kind: next, document: d }), actions)}
      {document && kind === "preview" ? (
        <PreviewDocumentDialog document={document} actions={actions} onClose={close} />
      ) : null}
      {document && kind === "correct" && options ? (
        <CorrectDocumentDialog document={document} options={options} onClose={close} />
      ) : null}
      {document && kind === "replace" ? (
        <ReplaceFileDialog document={document} onClose={close} />
      ) : null}
      {document && kind === "error" ? (
        <MarkErrorDialog document={document} onMarked={actions.markedError} onClose={close} />
      ) : null}
    </>
  );
}
