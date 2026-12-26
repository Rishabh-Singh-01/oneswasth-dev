import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useClinicTime } from "../../auth";
import { usePatientDocuments } from "../api";
import { useDocumentText } from "../use-document-text";

/** How many documents a patient has, and the newest. Nothing without any, or when it fails. */
export function DocumentsGlance({ patientId }: { patientId: string }) {
  const { t } = useTranslation("documents");
  const { date } = useClinicTime();
  const text = useDocumentText();
  const page = usePatientDocuments(patientId).data?.pages[0];
  const latest = page?.items[0];
  if (!latest) {
    return null;
  }
  return (
    <div className="flex flex-col gap-0.5">
      <p className="text-body-sm text-on-surface-variant">
        <Link
          to={`/patients/${patientId}?tab=documents`}
          className="font-medium text-primary hover:underline"
        >
          {t("glance.title")}
        </Link>
      </p>
      <p className="wrap-break-word text-body-sm">
        {t("glance.text", {
          count: page.count,
          title: text.title(latest),
          date: date(latest.documentDate ?? latest.uploadedAt),
        })}
      </p>
    </div>
  );
}
