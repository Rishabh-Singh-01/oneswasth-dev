import { formatIndianMobile, type ReceptionistSummary } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { Alert } from "../../../components/ui/alert";
import { Avatar } from "../../../components/ui/avatar";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardHeader, CardTitle } from "../../../components/ui/card";
import { EmptyState } from "../../../components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../components/ui/table";
import { useSetReceptionistStatus } from "../api";

function StatusDialog({ person, onClose }: { person: ReceptionistSummary; onClose: () => void }) {
  const { t } = useTranslation("staff");
  const action = person.status === "active" ? "deactivate" : "reactivate";
  const change = useSetReceptionistStatus(person.id);
  return (
    <ConfirmDialog
      open
      onClose={onClose}
      icon={action === "deactivate" ? "person_off" : "person_add"}
      tone={action === "deactivate" ? "error" : "info"}
      title={t(`receptionists.${action}Title`, { name: person.fullName })}
      confirmLabel={t(`${action}.button`)}
      destructive={action === "deactivate"}
      action={change}
      onConfirm={() => change.mutate(action, { onSuccess: onClose })}
    >
      <p className="text-body-md">{t(`receptionists.${action}Body`, { name: person.fullName })}</p>
    </ConfirmDialog>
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
    <TableRow>
      <TableCell>
        <div className="flex items-center gap-gutter-md">
          <Avatar tone={active ? "solid" : "soft"} name={person.fullName} />
          <span className="font-title text-title-sm">{person.fullName}</span>
        </div>
      </TableCell>
      <TableCell className="whitespace-nowrap tabular">
        {formatIndianMobile(person.mobileE164)}
      </TableCell>
      <TableCell>
        <Badge variant={active ? "success" : "neutral"} dot>
          {t(`status.${person.status}`)}
        </Badge>
      </TableCell>
      <TableCell className="text-right">
        <Button
          size="sm"
          variant={active ? "danger" : "secondary"}
          aria-label={`${verb}: ${person.fullName}`}
          onClick={() => onAction(person)}
        >
          {verb}
        </Button>
      </TableCell>
    </TableRow>
  );
}

function People({
  people,
  onAction,
}: {
  people: ReceptionistSummary[];
  onAction: (p: ReceptionistSummary) => void;
}) {
  const { t } = useTranslation("staff");
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("receptionists.columns.name")}</TableHead>
          <TableHead>{t("receptionists.columns.mobile")}</TableHead>
          <TableHead>{t("receptionists.columns.status")}</TableHead>
          <TableHead>
            <span className="sr-only">{t("receptionists.columns.action")}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {people.map((p) => (
          <PersonRow key={p.id} person={p} onAction={onAction} />
        ))}
      </TableBody>
    </Table>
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
      <Alert variant="info">
        <span className="text-body-sm">{t("receptionists.limit")}</span>
      </Alert>
      <Card>
        {active ? (
          <People people={[active]} onAction={setTarget} />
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
          <People people={earlier} onAction={setTarget} />
        </Card>
      ) : null}
      {target ? <StatusDialog person={target} onClose={() => setTarget(null)} /> : null}
    </>
  );
}
