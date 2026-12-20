import { formatIndianMobile, type ReceptionistSummary } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";
import { Avatar } from "../../../components/ui/avatar";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "../../../components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../components/ui/table";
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
          title={t(`staff:receptionists.${action}Title`, { name: person.fullName })}
          closeLabel={t("common:close")}
        />
        <DialogBody className="flex flex-col gap-gutter-md">
          <p className="text-body-md">{t(`staff:receptionists.${action}Body`)}</p>
          {change.error ? <Alert variant="error">{t(errorKey(change.error))}</Alert> : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            {t("common:cancel")}
          </Button>
          <Button
            variant={action === "deactivate" ? "destructive" : "primary"}
            disabled={change.isPending}
            onClick={() => change.mutate(action, { onSuccess: onClose })}
          >
            {t(`staff:${action}.button`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The clinic's receptionist account(s) with deactivate and reactivate (one may be active). */
export function ReceptionistsTable({
  people,
  readOnly = false,
}: {
  people: ReceptionistSummary[];
  readOnly?: boolean;
}) {
  const { t } = useTranslation("staff");
  const [target, setTarget] = useState<ReceptionistSummary | null>(null);
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("receptionists.name")}</TableHead>
            <TableHead>{t("receptionists.mobile")}</TableHead>
            <TableHead>{t("receptionists.status")}</TableHead>
            {readOnly ? null : (
              <TableHead>
                <span className="sr-only">{t("deactivate.button")}</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {people.map((p) => (
            <TableRow key={p.id}>
              <TableCell>
                <div className="flex items-center gap-gutter-md">
                  <Avatar size="sm" name={p.fullName} />
                  <span className="font-label text-label-lg">{p.fullName}</span>
                </div>
              </TableCell>
              <TableCell className="font-mono tabular">
                {formatIndianMobile(p.mobileE164)}
              </TableCell>
              <TableCell>
                <Badge variant={p.status === "active" ? "success" : "neutral"} dot>
                  {t(`status.${p.status}`)}
                </Badge>
              </TableCell>
              {readOnly ? null : (
                <TableCell className="text-right">
                  <Button
                    size="sm"
                    variant={p.status === "active" ? "danger" : "secondary"}
                    aria-label={`${t(p.status === "active" ? "deactivate.button" : "reactivate.button")}: ${p.fullName}`}
                    onClick={() => setTarget(p)}
                  >
                    {t(p.status === "active" ? "deactivate.button" : "reactivate.button")}
                  </Button>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {target ? <ConfirmDialog person={target} onClose={() => setTarget(null)} /> : null}
    </>
  );
}
