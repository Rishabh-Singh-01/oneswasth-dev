import type { DoctorQueue, QueueVisit } from "@oneswasth/shared";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";
import { Avatar } from "../../../components/ui/avatar";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { Icon } from "../../../components/ui/icon";
import { IconButton } from "../../../components/ui/icon-button";
import { takesPatients } from "../board";
import type { QueueActions } from "../use-queue-actions";
import { AvailabilityBadge } from "./AvailabilityBadge";
import { AvailabilitySelect } from "./AvailabilitySelect";
import { ConsultingBand } from "./ConsultingBand";
import type { OpenVisitDialog } from "./VisitDialogs";
import { WaitingTable } from "./WaitingTable";

function PanelHead({ doctor, headingId }: { doctor: DoctorQueue; headingId: string }) {
  const { t } = useTranslation("queue");
  return (
    <div className="flex flex-wrap items-center gap-gutter-md border-b border-outline-variant px-gutter-xl py-gutter-lg">
      <Avatar name={doctor.fullName} tone={doctor.isActive ? "solid" : "soft"} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <h2 id={headingId} className="font-headline text-headline-md">
            {doctor.fullName}
          </h2>
          {doctor.isActive ? (
            <AvailabilityBadge status={doctor.availability.status} />
          ) : (
            <Badge>{t("doctor.deactivated")}</Badge>
          )}
        </div>
        <p className="text-body-sm text-on-surface-variant">
          {[doctor.specialization, doctor.room].filter(Boolean).join(" · ")}
        </p>
      </div>
      {doctor.isActive ? (
        <AvailabilitySelect availability={doctor.availability} doctorName={doctor.fullName} />
      ) : null}
    </div>
  );
}

function RowActions({
  doctor,
  visit,
  index,
  actions,
  open,
}: {
  doctor: DoctorQueue;
  visit: QueueVisit;
  /** Its place in the waiting list, from 0. */
  index: number;
  actions: QueueActions;
  open: OpenVisitDialog;
}) {
  const { t } = useTranslation("queue");
  const name = visit.patient.fullName;
  const { offline } = actions;
  const move = (direction: "up" | "down") => actions.move(doctor.waiting, index, direction);
  return (
    <>
      <IconButton
        icon="arrow_upward"
        size="sm"
        label={t("actions.moveUp", { name })}
        disabled={offline || index === 0}
        onClick={() => move("up")}
      />
      <IconButton
        icon="arrow_downward"
        size="sm"
        label={t("actions.moveDown", { name })}
        disabled={offline || index === doctor.waiting.length - 1}
        onClick={() => move("down")}
      />
      <Button
        variant="tonal"
        size="xs"
        disabled={offline || actions.busy}
        aria-label={t("actions.startFor", { name })}
        onClick={() => actions.start(visit, doctor)}
      >
        {t("actions.start")}
      </Button>
      <Button
        variant="ghost"
        size="xs"
        disabled={offline}
        aria-label={t("actions.reassignFor", { name })}
        onClick={() => open("reassign", visit)}
      >
        {t("actions.reassign")}
      </Button>
      <IconButton
        icon="close"
        size="sm"
        label={t("actions.cancelFor", { name })}
        disabled={offline}
        onClick={() => open("cancel", visit)}
      />
    </>
  );
}

/** One doctor on reception's screen: availability, who is inside, and who waits. */
export function DoctorQueuePanel({
  doctor,
  now,
  actions,
  open,
}: {
  doctor: DoctorQueue;
  now: number;
  actions: QueueActions;
  open: OpenVisitDialog;
}) {
  const { t } = useTranslation("queue");
  const headingId = useId();
  const count = doctor.waiting.length;
  return (
    <Card>
      <section aria-labelledby={headingId}>
        <PanelHead doctor={doctor} headingId={headingId} />
        {takesPatients(doctor) ? null : (
          <Alert variant="warning" icon="block" className="rounded-none border-x-0 border-t-0">
            {t("doctor.blocked", { count })}
          </Alert>
        )}
        <ConsultingBand
          visit={doctor.consulting}
          now={now}
          actions={actions}
          onCorrect={(visit) => open("correct", visit)}
        />
        <div className="flex flex-wrap items-center justify-between gap-gutter-lg px-gutter-xl pt-gutter-lg pb-gutter-sm">
          <h3 className="font-title text-title-sm">{t("waiting.title", { count })}</h3>
          {doctor.consulting && count > 0 ? (
            <p className="flex items-center gap-1.5 text-body-sm text-on-surface-variant">
              <Icon name="info" size="sm" />
              {t("waiting.startHelp")}
            </p>
          ) : null}
        </div>
        <WaitingTable waiting={doctor.waiting} now={now}>
          {(visit, index) => (
            <RowActions doctor={doctor} visit={visit} index={index} actions={actions} open={open} />
          )}
        </WaitingTable>
      </section>
    </Card>
  );
}
