import type { QueueVisit } from "@oneswasth/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { SpotlightCard } from "../../../components/SpotlightCard";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Icon } from "../../../components/ui/icon";
import { IdChip } from "../../../components/ui/id-chip";
import type { QueueActions } from "../use-queue-actions";
import { useVisitText } from "../use-visit-text";

/** The patient in consultation, on the doctor's own screen. */
export function CurrentPatient({
  visit,
  now,
  actions,
  aside,
}: {
  visit: QueueVisit;
  now: number;
  actions: QueueActions;
  aside: ReactNode;
}) {
  const { t } = useTranslation(["queue", "visits"]);
  const text = useVisitText();
  const since = visit.consultingAt ?? visit.registeredAt;
  return (
    <SpotlightCard
      name={visit.patient.fullName}
      eyebrow={
        <>
          <Badge variant="info" dot>
            {t("queue:consulting.now")}
          </Badge>
          <IdChip>{text.number(visit)}</IdChip>
          <span>
            {[
              t(`queue:type.${visit.type}`),
              t("queue:consulting.started", { time: text.time(since) }),
              text.minutes(since, now),
            ].join(" · ")}
          </span>
        </>
      }
      facts={text.patientFacts(visit)}
      aside={aside}
      actions={
        <>
          <Button
            leadingIcon="check_circle"
            disabled={actions.offline || actions.busy}
            onClick={() => actions.complete(visit)}
          >
            {t("queue:actions.complete")}
          </Button>
          <Button asChild variant="secondary">
            <Link to={`/visits/${visit.id}`}>
              <Icon name="clinical_notes" size="md" />
              {t("visits:today.open")}
            </Link>
          </Button>
          <Button asChild variant="secondary">
            <Link to={`/patients/${visit.patient.id}`}>
              <Icon name="folder_shared" size="md" />
              {t("queue:actions.profile")}
            </Link>
          </Button>
        </>
      }
    >
      {visit.reason ? (
        <dl className="rounded-lg border border-outline-variant bg-surface-container-low px-gutter-lg py-gutter-md">
          <dt className="text-body-sm text-on-surface-variant">{t("queue:add.reason")}</dt>
          <dd className="font-medium wrap-break-word">{visit.reason}</dd>
        </dl>
      ) : null}
    </SpotlightCard>
  );
}
