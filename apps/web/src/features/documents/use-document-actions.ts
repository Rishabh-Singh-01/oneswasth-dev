import type { Document } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { startDownload } from "../../lib/download";
import { useOffline } from "../../lib/realtime";
import { showToast } from "../../lib/toast";
import { useRun } from "../../lib/use-run";
import { useRestoreDocument } from "./api";
import { documentLink } from "./transfer";
import { useDocumentText } from "./use-document-text";

/** The one-click actions on a document. */
export function useDocumentActions() {
  const { t } = useTranslation("documents");
  const text = useDocumentText();
  const offline = useOffline();
  const run = useRun();
  const restore = useRestoreDocument();
  const putBack = (d: Document) =>
    run(restore.mutateAsync({ id: d.id, body: { expectedVersion: d.version } }), (saved) =>
      showToast({ message: t("toast.restored", { title: text.title(saved) }) }),
    );
  return {
    offline,
    busy: restore.isPending,
    restore: putBack,
    download: (d: Document, fileId = d.file.id) =>
      run(documentLink(d.id, { fileId, download: "true" }), ({ signedUrl }) =>
        startDownload(signedUrl),
      ),
    /** After a dialog has marked it. */
    markedError: (saved: Document) =>
      showToast({
        message: t("toast.markedError", { title: text.title(saved) }),
        action: { label: t("toast.undo"), run: () => putBack(saved) },
      }),
  };
}
export type DocumentActions = ReturnType<typeof useDocumentActions>;
