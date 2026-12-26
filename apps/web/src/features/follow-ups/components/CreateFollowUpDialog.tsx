import { type CreateFollowUpRequest, newId } from "@oneswasth/shared";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChosenPatient } from "../../../components/ChosenPatient";
import { DialogForm } from "../../../components/DialogForm";
import { Dialog, DialogContent, DialogHeader } from "../../../components/ui/dialog";
import { showToast } from "../../../lib/toast";
import { whenSaved } from "../../../lib/when-saved";
import { useClinicTime } from "../../auth";
import { useCreateFollowUp } from "../api";
import {
  type DoctorChoice,
  type FollowUpDraft,
  type FollowUpOptions,
  isDueDateValid,
} from "../follow-up-form";
import { FollowUpFields } from "./FollowUpFields";

export type FollowUpPatient = { id: string; fullName: string; hasMobile?: boolean | undefined };
/** The patient search, which belongs to the patients feature. `error`: nobody was chosen. */
export type FindFollowUpPatient = (props: {
  onPick: (patient: FollowUpPatient) => void;
  error: string | undefined;
}) => ReactNode;

/** What is filled in when the dialog opens. */
export type FollowUpStart = {
  /** Fixed, unless the patient can be searched for. */
  patient?: FollowUpPatient | undefined;
  /** The visit it is created in, and its doctor. */
  visitId?: string | undefined;
  doctor?: DoctorChoice | undefined;
};

/** A doctor cannot see the clinic's other doctors, but may leave it with the visit's own. */
function doctorsFor({ doctors, ownDoctorId }: FollowUpOptions, visitDoctor?: DoctorChoice) {
  const isMissing = visitDoctor && !doctors.some((d) => d.doctorId === visitDoctor.doctorId);
  return ownDoctorId && isMissing ? [visitDoctor, ...doctors] : doctors;
}

function toRequest(
  { visitId, ...ids }: { id: string; patientId: string; visitId: string | undefined },
  { dueDate, reminderChannel, assignedDoctorId, instructions }: FollowUpDraft,
): CreateFollowUpRequest {
  const text = instructions.trim();
  return {
    ...ids,
    dueDate,
    reminderChannel,
    ...(visitId ? { sourceVisitId: visitId } : {}),
    ...(assignedDoctorId ? { assignedDoctorId } : {}),
    ...(text ? { instructions: text } : {}),
  };
}

export function CreateFollowUpDialog({
  start,
  options,
  findPatient,
  onClose,
}: {
  start: FollowUpStart;
  options: FollowUpOptions;
  findPatient?: FindFollowUpPatient | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation(["followUps", "common"]);
  const { date } = useClinicTime();
  // One id per form, so a retry after a lost response does not create two.
  const [id] = useState(newId);
  const [patient, setPatient] = useState(start.patient);
  const [tried, setTried] = useState(false);
  const doctors = doctorsFor(options, start.doctor);
  const wanted = start.doctor?.doctorId ?? options.ownDoctorId;
  const [draft, setDraft] = useState<FollowUpDraft>({
    dueDate: "",
    reminderChannel: options.channel,
    assignedDoctorId: doctors.find((d) => d.doctorId === wanted)?.doctorId ?? "",
    instructions: "",
  });
  const create = useCreateFollowUp();
  const submit = () => {
    setTried(true);
    if (!(patient && isDueDateValid(draft.dueDate, options.today))) {
      return;
    }
    const body = toRequest({ id, patientId: patient.id, visitId: start.visitId }, draft);
    whenSaved(create.mutateAsync(body), (saved) => {
      const facts = { name: patient.fullName, date: date(saved.dueDate) };
      showToast({ message: t("followUps:toast.created", facts) });
      onClose();
    });
  };
  const change = { label: t("followUps:form.change"), onClick: () => setPatient(undefined) };
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader
          icon="event_repeat"
          title={t("followUps:form.createTitle")}
          description={t("followUps:form.help")}
          closeLabel={t("common:close")}
        />
        <DialogForm
          action={create}
          onSubmit={submit}
          onCancel={onClose}
          submitLabel={t("followUps:form.submit")}
        >
          {patient ? (
            <ChosenPatient
              name={patient.fullName}
              label={t("followUps:form.patient")}
              change={findPatient && change}
            />
          ) : (
            findPatient?.({
              onPick: setPatient,
              error: tried ? t("followUps:form.patientRequired") : undefined,
            })
          )}
          <FollowUpFields
            draft={draft}
            onChange={(next) => setDraft((d) => ({ ...d, ...next }))}
            doctors={doctors}
            today={options.today}
            hasMobile={patient?.hasMobile}
            tried={tried}
          />
        </DialogForm>
      </DialogContent>
    </Dialog>
  );
}
