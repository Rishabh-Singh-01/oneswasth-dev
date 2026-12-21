import type { DoctorDetail } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "../../../components/ui/dialog";
import { errorKey } from "../../../lib/api/client";
import { useDeactivationImpact, useSetDoctorStatus } from "../api";

function ImpactList({ doctorId }: { doctorId: string }) {
  const { t } = useTranslation("staff");
  const impact = useDeactivationImpact(doctorId, true);
  return (
    <QueryState query={impact}>
      {(i) => (
        <ul className="flex list-disc flex-col gap-gutter-sm pl-gutter-xl text-body-md">
          <li>{t("deactivate.blocked")}</li>
          <li>{t("deactivate.kept", { count: i.weeklyBlocksKept })}</li>
          {i.isSelf ? <li>{t("deactivate.self")}</li> : null}
          {i.setupBecomesIncomplete ? (
            <li className="font-label">{t("deactivate.lastDoctor")}</li>
          ) : null}
        </ul>
      )}
    </QueryState>
  );
}

/** Deactivate (after the impact preview) or reactivate (a single confirm) a doctor. */
export function DoctorStatusDialog({
  doctor,
  action,
  onClose,
}: {
  doctor: DoctorDetail;
  action: "deactivate" | "reactivate" | null;
  onClose: () => void;
}) {
  const { t } = useTranslation(["staff", "common", "errors"]);
  const change = useSetDoctorStatus(doctor.id);
  const open = action !== null;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          change.reset();
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader
          icon={action === "reactivate" ? "person_add" : "person_off"}
          tone={action === "reactivate" ? "info" : "error"}
          title={t(`staff:${action ?? "deactivate"}.title`, { name: doctor.fullName })}
          closeLabel={t("common:close")}
        />
        <DialogBody className="flex flex-col gap-gutter-md">
          {action === "deactivate" ? <ImpactList doctorId={doctor.id} /> : null}
          {action === "reactivate" ? (
            <p className="text-body-md">{t("staff:reactivate.body")}</p>
          ) : null}
          {change.error ? <Alert variant="error">{t(errorKey(change.error))}</Alert> : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            {t("common:cancel")}
          </Button>
          <Button
            variant={action === "deactivate" ? "destructive" : "primary"}
            loading={change.isPending}
            disabled={action === null}
            onClick={() => action && change.mutate(action, { onSuccess: onClose })}
          >
            {t(`staff:${action ?? "deactivate"}.confirm`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
