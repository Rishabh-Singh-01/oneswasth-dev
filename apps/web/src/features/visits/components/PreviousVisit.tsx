import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { usePreviousVisit } from "../api";
import { useClinicTime } from "../use-clinic-time";
import { NoteSummary } from "./NoteSummary";

type PreviousVisitProps = {
  patientId: string;
  /** Whose queue it is: their own visit says "you". */
  doctorId: string | undefined;
};

/**
 * The last completed visit, beside the patient in consultation. An extra: while it loads or when it
 * fails there is simply nothing, and the queue works on.
 */
export function PreviousVisit({ patientId, doctorId }: PreviousVisitProps) {
  const { t } = useTranslation("visits");
  const { date } = useClinicTime();
  const { data } = usePreviousVisit(patientId);
  if (!data) {
    return null;
  }
  const [visit] = data.items;
  const isOwn = doctorId !== undefined && visit?.doctorId === doctorId;
  return (
    <>
      <h3 className="text-eyebrow text-on-surface-variant uppercase">{t("previous.glance")}</h3>
      {visit ? (
        <div className="mt-gutter-md flex flex-col gap-0.5">
          <p className="text-body-sm text-on-surface-variant tabular">
            {`${t("previous.title")} · `}
            <Link to={`/visits/${visit.id}`} className="font-medium text-primary hover:underline">
              {date(visit.clinicDate)}
            </Link>
            {` · ${isOwn ? t("previous.you") : visit.doctorName}`}
          </p>
          <NoteSummary visit={visit} />
        </div>
      ) : (
        <p className="mt-gutter-md text-body-sm">{t("previous.none")}</p>
      )}
    </>
  );
}
