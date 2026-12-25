import { CreateDoctorDateExceptionRequest, type DoctorDetail } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import {
  type SpecialDayDraft,
  SpecialDayForm,
} from "../../../components/special-days/SpecialDayForm";
import { Dialog, DialogContent, DialogHeader } from "../../../components/ui/dialog";
import { useAddLeave } from "../api";

/** The request for a draft: leave carries no times, an empty note is left out. */
const toRequest = (id: string, d: SpecialDayDraft) => ({
  id,
  date: d.date,
  kind: d.hasHours ? "modified_hours" : "unavailable",
  ...(d.hasHours ? { startsAt: d.from, endsAt: d.to } : {}),
  ...(d.note ? { note: d.note } : {}),
});

function AddLeaveForm({ doctorId, onDone }: { doctorId: string; onDone: () => void }) {
  const { t } = useTranslation("staff");
  return (
    <SpecialDayForm
      schema={CreateDoctorDateExceptionRequest}
      toRequest={toRequest}
      add={useAddLeave(doctorId)}
      onDone={onDone}
      texts={{
        date: t("leave.date"),
        kind: t("leave.kind"),
        dayOff: t("leave.kinds.unavailable"),
        otherHours: t("leave.kinds.modified_hours"),
        hours: t("leave.hours"),
        from: t("leave.from"),
        to: t("leave.to"),
        note: t("leave.reason"),
        notePlaceholder: t("leave.reasonPlaceholder"),
        submit: t("leave.submit"),
      }}
    />
  );
}

export function AddLeaveDialog({
  doctor,
  open,
  onOpenChange,
}: {
  doctor: DoctorDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["staff", "common"]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader
          title={t("staff:leave.addTitle", { name: doctor.fullName })}
          description={t("staff:leave.addHelp")}
          closeLabel={t("common:close")}
        />
        {open ? <AddLeaveForm doctorId={doctor.id} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}
