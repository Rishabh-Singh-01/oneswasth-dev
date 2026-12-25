import type { QueueVisit } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Avatar } from "../../../components/ui/avatar";
import { Button } from "../../../components/ui/button";
import { Icon } from "../../../components/ui/icon";
import type { QueueActions } from "../use-queue-actions";
import { useVisitText } from "../use-visit-text";

/** Who is with the doctor now, on reception's screen. */
export function ConsultingBand({
  visit,
  now,
  actions,
  onCorrect,
}: {
  visit: QueueVisit | undefined;
  now: number;
  actions: QueueActions;
  onCorrect: (visit: QueueVisit) => void;
}) {
  const { t } = useTranslation("queue");
  const text = useVisitText();
  if (!visit) {
    return (
      <div className="border-b border-outline-variant bg-surface-container-low/60 px-gutter-xl py-gutter-lg">
        <p className="font-title text-title-sm">{t("consulting.none")}</p>
        <p className="text-body-sm text-on-surface-variant">{t("consulting.noneHelp")}</p>
      </div>
    );
  }
  const since = visit.consultingAt ?? visit.registeredAt;
  const disabled = actions.offline || actions.busy;
  return (
    <div className="flex flex-wrap items-center gap-gutter-lg border-b border-outline-variant bg-primary-container px-gutter-xl py-gutter-lg">
      <Avatar name={visit.patient.fullName} size="lg" tone="outline" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-gutter-sm text-label-sm text-on-primary-container tabular">
          <span aria-hidden="true" className="size-2 rounded-full bg-primary" />
          {t("consulting.nowFor", { time: text.minutes(since, now) })}
        </p>
        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-gutter-sm">
          <Link
            to={`/patients/${visit.patient.id}`}
            className="font-title text-title-md hover:text-primary"
          >
            {visit.patient.fullName}
          </Link>
          <span className="text-body-sm text-on-surface-variant tabular">
            {[
              text.facts(visit),
              t(`type.${visit.type}`),
              t("consulting.started", { time: text.time(since) }),
            ].join(" · ")}
          </span>
        </p>
      </div>
      <div className="flex flex-wrap gap-gutter-sm">
        <Button asChild variant="ghost" size="sm">
          <Link
            to={`/patients/${visit.patient.id}`}
            aria-label={t("actions.openProfileFor", { name: visit.patient.fullName })}
          >
            {t("actions.openProfile")}
          </Link>
        </Button>
        <Button variant="ghost" size="sm" disabled={disabled} onClick={() => onCorrect(visit)}>
          {t("actions.correct")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() => actions.complete(visit)}
        >
          <Icon name="check_circle" size="md" className="text-success" />
          {t("actions.complete")}
        </Button>
      </div>
    </div>
  );
}
