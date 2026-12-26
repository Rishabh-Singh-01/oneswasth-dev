import type { DocumentFile } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { useDocumentText } from "../use-document-text";

/** The current file and the ones it replaced, newest first. */
export function DocumentVersions({
  files,
  shownId,
  onShow,
}: {
  files: readonly DocumentFile[];
  shownId: string;
  onShow: (fileId: string) => void;
}) {
  const { t } = useTranslation("documents");
  const text = useDocumentText();
  return (
    <section aria-label={t("preview.versions")}>
      <h3 className="font-title text-title-sm">{t("preview.versions")}</h3>
      <ul className="mt-gutter-sm flex flex-col gap-gutter-sm">
        {files.map((file, i) => (
          <li key={file.id} className="flex flex-wrap items-center gap-gutter-sm text-body-sm">
            <span className="font-medium">{t("row.version", { number: file.versionNumber })}</span>
            {i === 0 ? <Badge>{t("preview.current")}</Badge> : null}
            <span className="flex-1 text-on-surface-variant tabular">{text.uploaded(file)}</span>
            <Button
              variant="ghost"
              size="xs"
              aria-pressed={file.id === shownId}
              aria-label={`${t("preview.view")}: ${t("row.version", { number: file.versionNumber })}`}
              onClick={() => onShow(file.id)}
            >
              {t("preview.view")}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
