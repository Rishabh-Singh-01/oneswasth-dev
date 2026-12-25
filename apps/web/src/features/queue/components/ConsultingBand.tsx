import type { QueueVisit } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Avatar } from "../../../components/ui/avatar";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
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
    <div className="flex flex-wrap items-center gap-gutter-lg border-b border-outline-variant bg-primary-container/50 px-gutter-xl py-gutter-lg">
      <Avatar name={visit.patient.fullName} size="lg" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-gutter-sm text-label-sm text-on-primary-container tabular">
          <Badge variant="info" dot>
            {t("consulting.now")}
          </Badge>
          {text.minutes(since, now)}
        </p>
        <p className="mt-gutter-xs">
          <Link
            to={`/patients/${visit.patient.id}`}
            className="font-title text-title-md hover:text-primary"
          >
            {visit.patient.fullName}
          </Link>
        </p>
        <p className="text-body-sm text-on-surface-variant tabular">
          {`${text.facts(visit)} · ${t("consulting.started", { time: text.time(since) })}`}
        </p>
      </div>
      <div className="flex flex-wrap gap-gutter-sm">
        <Button variant="ghost" size="sm" disabled={disabled} onClick={() => onCorrect(visit)}>
          {t("actions.correct")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          leadingIcon="check_circle"
          disabled={disabled}
          onClick={() => actions.end(visit, "completed")}
        >
          {t("actions.complete")}
        </Button>
      </div>
    </div>
  );
}
