import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button } from "../../../components/ui/button";
import { VisitStatusBadge } from "../../../components/VisitStatusBadge";
import type { RowActionsProps } from "../row-actions";
import { RowMenu } from "./RowMenu";

function Scheduled({ appointment: a, today, actions, onArrive, open }: RowActionsProps) {
  const { t } = useTranslation("appointments");
  const { offline, busy } = actions;
  const named = (action: string) => t("actions.named", { action, name: a.patient.fullName });
  return (
    <>
      {a.clinicDate === today ? (
        <Button
          variant="tonal"
          size="xs"
          disabled={offline || busy}
          aria-label={named(t("actions.arrive"))}
          onClick={() => onArrive(a)}
        >
          {t("actions.arrive")}
        </Button>
      ) : null}
      {a.attentionReason && a.clinicDate >= today ? (
        <Button
          variant="secondary"
          size="xs"
          disabled={offline || busy}
          aria-label={named(t("actions.keep"))}
          onClick={() => actions.keep(a)}
        >
          {t("actions.keep")}
        </Button>
      ) : null}
      <Button
        variant={a.attentionReason ? "secondary" : "ghost"}
        size="xs"
        disabled={offline}
        aria-label={named(t("actions.reschedule"))}
        onClick={() => open("reschedule", a)}
      >
        {t("actions.reschedule")}
      </Button>
    </>
  );
}

/** Where someone who arrived is now, or the button that adds them to a queue. */
function Arrived({ appointment: a, today, addToQueue, queuePlace }: RowActionsProps) {
  const { t } = useTranslation("appointments");
  if (!a.visit) {
    return null;
  }
  if (a.visit.status === "registered" && a.clinicDate === today) {
    return addToQueue(a);
  }
  const place = queuePlace(a.visit.id);
  const where = place > 0 ? t("inQueue", { place }) : undefined;
  const note = a.visit.status === "cancelled" ? t("visitCancelled") : where;
  return note ? (
    <span className="text-body-sm text-on-surface-variant tabular">{note}</span>
  ) : (
    <VisitStatusBadge status={a.visit.status} />
  );
}

function Closed({ appointment: a, actions, open }: RowActionsProps) {
  const { t } = useTranslation("appointments");
  const name = a.patient.fullName;
  if (a.status === "completed") {
    return (
      <Button asChild variant="ghost" size="xs">
        <Link
          to={`/patients/${a.patient.id}`}
          aria-label={t("actions.named", { action: t("actions.openProfile"), name })}
        >
          {t("actions.openProfile")}
        </Link>
      </Button>
    );
  }
  return (
    <Button
      variant="ghost"
      size="xs"
      disabled={actions.offline}
      aria-label={t("actions.named", { action: t("actions.rebook"), name })}
      onClick={() => open("rebook", a)}
    >
      {t("actions.rebook")}
    </Button>
  );
}

const BY_STATUS = {
  scheduled: Scheduled,
  arrived: Arrived,
  completed: Closed,
  cancelled: Closed,
  no_show: Closed,
} as const;

/** What reception can do with one appointment now. */
export function RowActions(props: RowActionsProps) {
  const Main = BY_STATUS[props.appointment.status];
  return (
    <>
      <Main {...props} />
      <RowMenu {...props} />
    </>
  );
}
