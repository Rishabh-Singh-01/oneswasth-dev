import { CreateDateExceptionRequest } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import {
  type SpecialDayDraft,
  SpecialDayForm,
} from "../../../components/special-days/SpecialDayForm";
import { Dialog, DialogContent, DialogHeader } from "../../../components/ui/dialog";
import { useAddDateException } from "../api";

/** The request for a draft: a closed day carries no times, an empty note is left out. */
const toRequest = (id: string, d: SpecialDayDraft) => ({
  id,
  date: d.date,
  kind: d.hasHours ? "modified_hours" : "closed",
  ...(d.hasHours ? { opensAt: d.from, closesAt: d.to } : {}),
  ...(d.note ? { note: d.note } : {}),
});

function AddHolidayForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation("clinic");
  return (
    <SpecialDayForm
      schema={CreateDateExceptionRequest}
      toRequest={toRequest}
      add={useAddDateException()}
      onDone={onDone}
      texts={{
        date: t("holidays.date"),
        kind: t("holidays.kind"),
        dayOff: t("dateExceptionKinds.closed"),
        otherHours: t("dateExceptionKinds.modified_hours"),
        hours: t("holidays.specialHours"),
        from: t("holidays.opens"),
        to: t("holidays.closes"),
        note: t("holidays.reason"),
        notePlaceholder: t("holidays.reasonPlaceholder"),
        submit: t("holidays.submit"),
      }}
    />
  );
}

export function AddHolidayDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["clinic", "common"]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader
          title={t("clinic:holidays.addTitle")}
          description={t("clinic:holidays.addHelp")}
          closeLabel={t("common:close")}
        />
        {open ? <AddHolidayForm onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}
