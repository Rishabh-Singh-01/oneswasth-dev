import { DocumentMimeType } from "@oneswasth/shared";
import { Trans, useTranslation } from "react-i18next";
import { FileDrop } from "../../../components/FileDrop";

const ACCEPT = DocumentMimeType.options.join(",");

/** Chooses the photos or PDFs of a document. */
export function DocumentDrop({
  multiple = false,
  onFiles,
  error,
  disabled,
}: {
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  error?: string | undefined;
  disabled?: boolean;
}) {
  const { t } = useTranslation("documents");
  return (
    <FileDrop
      accept={ACCEPT}
      multiple={multiple}
      onFiles={onFiles}
      disabled={disabled ?? false}
      error={error}
      help={t("drop.help")}
      title={
        <Trans
          t={t}
          i18nKey={multiple ? "drop.many" : "drop.one"}
          components={{ pick: <span className="text-primary underline" /> }}
        />
      }
    />
  );
}
