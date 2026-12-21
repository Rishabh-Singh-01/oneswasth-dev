import { formatIndianMobile, type ReceptionistSummary } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";
import { Avatar } from "../../../components/ui/avatar";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardDescription, CardHeader, CardRow, CardTitle } from "../../../components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "../../../components/ui/dialog";
import { EmptyState } from "../../../components/ui/empty-state";
import { errorKey } from "../../../lib/api/client";
import { useSetReceptionistStatus } from "../api";

function ConfirmDialog({ person, onClose }: { person: ReceptionistSummary; onClose: () => void }) {
  const { t } = useTranslation(["staff", "common", "errors"]);
  const action = person.status === "active" ? "deactivate" : "reactivate";
  const change = useSetReceptionistStatus(person.id);
  return (
    <Dialog open onOpenChange={(o) => (o ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader
          icon={action === "deactivate" ? "person_off" : "person_add"}
          tone={action === "deactivate" ? "error" : "info"}
          title={t(`staff:receptionists.${action}Title`, { name: person.fullName })}
          closeLabel={t("common:close")}
        />
        <DialogBody className="flex flex-col gap-gutter-md">
          <p className="text-body-md">
            {t(`staff:receptionists.${action}Body`, { name: person.fullName })}
          </p>
          {change.error ? <Alert variant="error">{t(errorKey(change.error))}</Alert> : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            {t("common:cancel")}
          </Button>
          <Button
            variant={action === "deactivate" ? "destructive" : "primary"}
            loading={change.isPending}
            onClick={() => change.mutate(action, { onSuccess: onClose })}
          >
            {t(`staff:${action}.button`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PersonRow({
  person,
  onAction,
}: {
  person: ReceptionistSummary;
  onAction: (p: ReceptionistSummary) => void;
}) {
  const { t } = useTranslation("staff");
  const active = person.status === "active";
  const verb = t(active ? "deactivate.button" : "reactivate.button");
  return (
    <CardRow>
      <div className="flex items-start gap-gutter-md">
        <Avatar size="xl" tone={active ? "info" : "neutral"} name={person.fullName} />
        <div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <p className="font-title text-title-md">{person.fullName}</p>
            <Badge variant={active ? "success" : "neutral"}>{t(`status.${person.status}`)}</Badge>
          </div>
          <p className="mt-gutter-xs font-mono text-mono-sm tabular text-on-surface-variant">
            {formatIndianMobile(person.mobileE164)}
          </p>
        </div>
      </div>
      <Button
        variant={active ? "danger" : "secondary"}
        leadingIcon={active ? "person_off" : "person_add"}
        aria-label={`${verb}: ${person.fullName}`}
        onClick={() => onAction(person)}
      >
        {verb}
      </Button>
    </CardRow>
  );
}

/**
 * The receptionist account: the one active person (or an empty state that points to OneSwasth
 * support), and any earlier ones, who can be reactivated while nobody else is active.
 */
export function ReceptionistsPanel({
  people,
  onAdd,
}: {
  people: ReceptionistSummary[];
  onAdd: () => void;
}) {
  const { t } = useTranslation("staff");
  const [target, setTarget] = useState<ReceptionistSummary | null>(null);
  const active = people.find((p) => p.status === "active");
  const earlier = people.filter((p) => p.status !== "active");
  return (
    <>
      <Card>
        {active ? (
          <>
            <CardHeader>
              <CardTitle>{t("receptionists.activeTitle")}</CardTitle>
              <CardDescription>{t("receptionists.limit")}</CardDescription>
            </CardHeader>
            <PersonRow person={active} onAction={setTarget} />
          </>
        ) : (
          <EmptyState
            icon="badge"
            title={t("receptionists.emptyTitle")}
            body={t("receptionists.emptyBody")}
            action={
              <Button leadingIcon="support_agent" onClick={onAdd}>
                {t("receptionists.add")}
              </Button>
            }
          />
        )}
      </Card>
      {earlier.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("receptionists.earlierTitle")}</CardTitle>
          </CardHeader>
          {earlier.map((p) => (
            <PersonRow key={p.id} person={p} onAction={setTarget} />
          ))}
        </Card>
      ) : null}
      {target ? <ConfirmDialog person={target} onClose={() => setTarget(null)} /> : null}
    </>
  );
}
