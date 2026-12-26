import type { PatientVisit } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";

/** What a visit left behind: `1 Rx · 2 reports · follow-up`. Empty when there is nothing. */
export function useRecordsText() {
  const { t } = useTranslation("visits");
  return ({ documents, followUp }: Pick<PatientVisit, "documents" | "followUp">): string =>
    [
      ...(["prescriptions", "medicalReports", "others"] as const).map((kind) =>
        documents[kind] > 0 ? t(`history.${kind}`, { count: documents[kind] }) : "",
      ),
      followUp ? t("history.followUp") : "",
    ]
      .filter(Boolean)
      .join(" · ");
}
