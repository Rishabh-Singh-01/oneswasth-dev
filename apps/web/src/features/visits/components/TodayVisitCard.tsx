import { formatVisitNumber, type PatientVisit } from "@oneswasth/shared";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Avatar } from "../../../components/ui/avatar";
import { Button } from "../../../components/ui/button";
import { Card, CardBody, CardHeader } from "../../../components/ui/card";
import { Icon } from "../../../components/ui/icon";
import { IdChip } from "../../../components/ui/id-chip";
import { VisitStatusBadge } from "../../../components/VisitStatusBadge";
import { useClinicTime } from "../use-clinic-time";

/** The patient is at the clinic today: with whom, since when and why. */
export function TodayVisitCard({ visit }: { visit: PatientVisit }) {
  const { t } = useTranslation(["visits", "queue"]);
  const { time } = useClinicTime();
  const headingId = useId();
  const doctor = visit.doctorName ?? t("visits:facts.noDoctor");
  return (
    <Card className="border-primary-border">
      <section aria-labelledby={headingId}>
        <CardHeader
          className="border-primary-border bg-primary-container"
          actions={
            <>
              <IdChip>{formatVisitNumber(visit.visitNumber)}</IdChip>
              <VisitStatusBadge status={visit.status} />
            </>
          }
        >
          <h2
            id={headingId}
            className="flex items-center gap-gutter-md font-title text-title-sm text-on-primary-container"
          >
            <Icon name="stethoscope" className="text-primary" />
            {t("visits:today.title")}
          </h2>
        </CardHeader>
        <CardBody className="flex flex-col items-start gap-gutter-lg">
          <div className="flex items-center gap-gutter-md">
            <Avatar name={doctor} size="sm" />
            <div>
              <p className="font-semibold">{doctor}</p>
              <p className="text-body-sm text-on-surface-variant tabular">
                {t("visits:today.checkedIn", {
                  type: t(`queue:type.${visit.type}`),
                  time: time(visit.registeredAt),
                })}
              </p>
            </div>
          </div>
          {visit.reason ? (
            <dl>
              <dt className="text-body-sm text-on-surface-variant">{t("visits:today.reason")}</dt>
              <dd className="wrap-break-word font-medium">{visit.reason}</dd>
            </dl>
          ) : null}
          <Button asChild variant="secondary" size="sm">
            <Link to={`/visits/${visit.id}`}>
              {t("visits:today.open")}
              <Icon name="arrow_forward" size="md" />
            </Link>
          </Button>
        </CardBody>
      </section>
    </Card>
  );
}
