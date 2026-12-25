import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { usePreviousVisit } from "../api";
import { useClinicTime } from "../use-clinic-time";
import { NoteSummary } from "./NoteSummary";

/**
 * The last completed visit, beside the patient in consultation. An extra: while it loads or when it
 * fails there is simply nothing, and the queue works on.
 */
export function PreviousVisit({ patientId }: { patientId: string }) {
  const { t } = useTranslation("visits");
  const { date } = useClinicTime();
  const { data } = usePreviousVisit(patientId);
  if (!data) {
    return null;
  }
  const [visit] = data.items;
  return (
    <>
      <h3 className="text-body-sm text-on-surface-variant">{t("previous.title")}</h3>
      {visit ? (
        <div className="mt-gutter-xs flex flex-col gap-gutter-xs">
          <p className="tabular">
            <Link
              to={`/visits/${visit.id}`}
              className="font-semibold text-on-surface hover:text-primary"
            >
              {date(visit.clinicDate)}
            </Link>
            <span className="text-body-sm text-on-surface-variant">{` · ${visit.doctorName}`}</span>
          </p>
          <NoteSummary visit={visit} />
        </div>
      ) : (
        <p className="mt-gutter-xs text-body-sm">{t("previous.none")}</p>
      )}
    </>
  );
}
