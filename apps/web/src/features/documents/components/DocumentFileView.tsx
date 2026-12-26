import type { DocumentFile } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { Button } from "../../../components/ui/button";
import { Icon } from "../../../components/ui/icon";
import { useObjectUrl } from "../../../lib/use-object-url";
import { useDocumentFile } from "../api";

/** One stored file: a photo as it is, a PDF through the browser's own viewer. */
export function DocumentFileView({
  documentId,
  file,
  title,
}: {
  documentId: string;
  file: DocumentFile;
  title: string;
}) {
  const { t } = useTranslation("documents");
  const query = useDocumentFile(documentId, file.id);
  const url = useObjectUrl(query.data);
  return (
    <QueryState query={query} keepData>
      {() =>
        file.mimeType === "application/pdf" ? (
          <div className="flex flex-col items-center gap-gutter-md rounded-lg border border-outline-variant bg-surface-container-low p-section text-center">
            <Icon name="description" size="2xl" className="text-primary" />
            <Button asChild size="sm">
              <a href={url} target="_blank" rel="noreferrer">
                <Icon name="open_in_new" size="md" />
                {t("preview.openPdf")}
              </a>
            </Button>
            <p className="text-body-sm text-on-surface-variant">{t("preview.pdfHelp")}</p>
          </div>
        ) : (
          <img
            src={url}
            alt={title}
            className="mx-auto max-w-full rounded-lg border border-outline-variant"
          />
        )
      }
    </QueryState>
  );
}
