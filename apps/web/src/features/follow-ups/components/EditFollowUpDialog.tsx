import type { FollowUp } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DialogForm } from "../../../components/DialogForm";
import { Dialog, DialogContent, DialogHeader } from "../../../components/ui/dialog";
import { showToast } from "../../../lib/toast";
import { whenSaved } from "../../../lib/when-saved";
import { useUpdateFollowUp } from "../api";
import { changesOf, draftOf, type FollowUpOptions, isDueDateValid } from "../follow-up-form";
import { FollowUpFields } from "./FollowUpFields";

export function EditFollowUpDialog({
  followUp,
  options,
  onClose,
}: {
  /** As it is now, so the next try after a refusal sends the current version. */
  followUp: FollowUp;
  options: FollowUpOptions;
  onClose: () => void;
}) {
  const { t } = useTranslation(["followUps", "common"]);
  const { fullName: name, mobileE164 } = followUp.patient;
  const [before] = useState(() => draftOf(followUp));
  const [draft, setDraft] = useState(before);
  const [tried, setTried] = useState(false);
  const update = useUpdateFollowUp();
  // Whoever has it now may be deactivated, or a doctor the signed-in one cannot see in a list.
  const { assignedDoctorId, assignedDoctorName } = followUp;
  const current =
    assignedDoctorId && !options.doctors.some((d) => d.doctorId === assignedDoctorId)
      ? [{ doctorId: assignedDoctorId, fullName: assignedDoctorName ?? "" }]
      : [];
  const submit = () => {
    setTried(true);
    if (!isDueDateValid(draft.dueDate, options.today, before.dueDate)) {
      return;
    }
    const changes = changesOf(before, draft);
    if (Object.keys(changes).length === 0) {
      onClose();
      return;
    }
    const body = { expectedVersion: followUp.version, ...changes };
    whenSaved(update.mutateAsync({ id: followUp.id, body }), () => {
      showToast({ message: t("followUps:toast.saved", { name }) });
      onClose();
    });
  };
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader
          icon="event_repeat"
          title={t("followUps:form.editTitle")}
          description={t("followUps:form.for", { name })}
          closeLabel={t("common:close")}
        />
        <DialogForm
          action={update}
          onSubmit={submit}
          onCancel={onClose}
          submitLabel={t("followUps:form.submit")}
        >
          <FollowUpFields
            draft={draft}
            onChange={(next) => setDraft((d) => ({ ...d, ...next }))}
            doctors={[...current, ...options.doctors]}
            today={options.today}
            dueDateBefore={before.dueDate}
            hasMobile={Boolean(mobileE164)}
            tried={tried}
          />
        </DialogForm>
      </DialogContent>
    </Dialog>
  );
}
