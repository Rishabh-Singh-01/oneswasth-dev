import { type FollowUp, formatVisitNumber } from "@oneswasth/shared";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";

function VisitLink({ visit }: { visit: { id: string; visitNumber: number } }) {
  return (
    <Link to={`/visits/${visit.id}`} className="font-medium text-primary hover:underline">
      {formatVisitNumber(visit.visitNumber)}
    </Link>
  );
}

/** What to do, and under it whose it is, where it came from and how it ended. */
export function FollowUpText({ followUp }: { followUp: FollowUp }) {
  const { t } = useTranslation("followUps");
  const { instructions, sourceVisit, resultingVisit, status, completedByVisit } = followUp;
  const byVisit = status === "completed" && completedByVisit ? resultingVisit : undefined;
  return (
    <div className="min-w-0">
      <p className={instructions ? "font-medium wrap-break-word" : "text-on-surface-variant"}>
        {instructions ?? t("row.noInstructions")}
      </p>
      <p className="text-body-sm text-on-surface-variant">
        {followUp.assignedDoctorName ?? t("row.unassigned")}
        {sourceVisit ? (
          <>
            {" · "}
            <Trans
              t={t}
              i18nKey="row.from"
              components={{ visit: <VisitLink visit={sourceVisit} /> }}
            />
          </>
        ) : null}
        {byVisit ? (
          <>
            {" · "}
            <Trans
              t={t}
              i18nKey="row.completedBy"
              components={{ visit: <VisitLink visit={byVisit} /> }}
            />
          </>
        ) : null}
        {status === "completed" && !completedByVisit ? ` · ${t("row.byHand")}` : null}
      </p>
      {status === "cancelled" && followUp.cancelReason ? (
        <p className="text-body-sm text-on-surface-variant wrap-break-word">
          {t("row.reason", { reason: followUp.cancelReason })}
        </p>
      ) : null}
    </div>
  );
}
