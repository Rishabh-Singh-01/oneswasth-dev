import type { Document } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { useClinicTime } from "../auth";

type Named = Pick<Document, "type" | "title">;

/** How a document is called and dated on every screen. */
export function useDocumentText() {
  const { t } = useTranslation("documents");
  const { date } = useClinicTime();
  const title = (d: Named): string => d.title ?? t(`type.${d.type}`);
  return {
    title,
    /** For a button that repeats in a list. */
    named: (action: string, d: Named) => t("actions.named", { action, title: title(d) }),
    dated: (d: Pick<Document, "documentDate">): string =>
      d.documentDate ? t("row.dated", { date: date(d.documentDate) }) : t("row.undated"),
    uploaded: (d: { uploadedAt: string; uploadedBy: string }): string =>
      t("row.uploaded", { date: date(d.uploadedAt), name: d.uploadedBy }),
  };
}
