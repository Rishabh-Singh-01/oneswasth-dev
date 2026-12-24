import { type PatientDetail, UpdatePatientRequest } from "@oneswasth/shared";
import type { ReactNode } from "react";
import { EditFormLayout } from "../../../components/EditFormLayout";
import { useRequestForm } from "../../../lib/form";
import { useUpdatePatient } from "../api";
import { isDobRefused, toUpdate, valuesOf } from "../patient-form";
import { CorrectionAlerts } from "./CorrectionAlerts";
import { PatientFields } from "./PatientFields";

const FORM_ID = "edit-patient";

/** Edits the registration details (`PATCH /v1/patients/{patientId}`), next to what doctors noted. */
export function EditPatientForm({
  patient,
  onReload,
  bar,
}: {
  patient: PatientDetail;
  onReload: () => void;
  bar: (actions: ReactNode) => ReactNode;
}) {
  const save = useUpdatePatient(patient.id);
  const edit = useRequestForm({
    schema: UpdatePatientRequest,
    values: valuesOf(patient),
    toRequest: toUpdate(patient),
    save,
  });
  return (
    <EditFormLayout
      id={FORM_ID}
      edit={edit}
      onReload={() => {
        save.reset();
        onReload();
      }}
      bar={bar}
      before={<CorrectionAlerts patient={patient} canResolve />}
    >
      <PatientFields form={edit.form} dobRefused={isDobRefused(save.error, edit.form.watch())} />
    </EditFormLayout>
  );
}
