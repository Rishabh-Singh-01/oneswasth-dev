import { type FollowUp, formatVisitNumber } from "@oneswasth/shared";
import { Fragment } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useClinicTime } from "../../auth";

function VisitLink({ visit }: { visit: { id: string; visitNumber: number } }) {
  return (
    <Link to={`/visits/${visit.id}`} className="font-medium text-primary hover:underline">
      {formatVisitNumber(visit.visitNumber)}
    </Link>
  );
}

type FollowUpTextProps = {
  followUp: FollowUp;
  /** Starts the second line with the day it is due, where no badge column shows it. */
  withDue?: boolean;
  /** Left out in a doctor's own list. */
  withDoctor?: boolean;
};

/** What to do, and under it whose it is, where it came from and how it ended. */
export function FollowUpText({ followUp, withDue = false, withDoctor = true }: FollowUpTextProps) {
  const { t } = useTranslation("followUps");
  const { date } = useClinicTime();
  const { instructions, sourceVisit, resultingVisit, status, completedByVisit } = followUp;
  const isCompleted = status === "completed";
  const facts = [
    withDue ? t("next.dueOn", { date: date(followUp.dueDate) }) : null,
    withDoctor ? (followUp.assignedDoctorName ?? t("row.unassigned")) : null,
    sourceVisit ? (
      <Trans
        key="from"
        t={t}
        i18nKey="row.from"
        components={{ visit: <VisitLink visit={sourceVisit} /> }}
      />
    ) : null,
    isCompleted && completedByVisit && resultingVisit ? (
      <Trans
        key="by"
        t={t}
        i18nKey="row.completedBy"
        components={{ visit: <VisitLink visit={resultingVisit} /> }}
      />
    ) : null,
    isCompleted && !completedByVisit ? t("row.byHand") : null,
  ].filter((fact) => fact !== null);
  return (
    <div className="min-w-0">
      <p className={instructions ? "font-medium wrap-break-word" : "text-on-surface-variant"}>
        {instructions ?? t("row.noInstructions")}
      </p>
      {facts.length > 0 ? (
        <p className="text-body-sm text-on-surface-variant tabular">
          {facts.map((fact, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed line of facts, never reordered
            <Fragment key={i}>
              {i > 0 ? " · " : null}
              {fact}
            </Fragment>
          ))}
        </p>
      ) : null}
      {status === "cancelled" && followUp.cancelReason ? (
        <p className="text-body-sm text-on-surface-variant wrap-break-word">
          {t("row.reason", { reason: followUp.cancelReason })}
        </p>
      ) : null}
    </div>
  );
}
