import { type PatientDetail, UpdatePatientRequest } from "@oneswasth/shared";
import type { ReactNode } from "react";
import { useForm } from "react-hook-form";
import { FormProblem } from "../../../components/FormProblem";
import { PageBody } from "../../../components/layout/PageBody";
import { SaveActions } from "../../../components/SaveActions";
import { requestResolver, useClearOnEdit } from "../../../lib/form";
import { useUpdatePatient } from "../api";
import { isDobRefused, type PatientValues, toUpdate, valuesOf } from "../patient-form";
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
  const form = useForm<PatientValues>({
    resolver: requestResolver<PatientValues>(UpdatePatientRequest, toUpdate(patient)),
    values: valuesOf(patient),
  });
  useClearOnEdit(form.watch, save.reset);
  const { isDirty } = form.formState;
  return (
    <>
      {bar(
        <SaveActions
          form={FORM_ID}
          dirty={isDirty}
          saving={save.isPending}
          saved={save.isSuccess && !isDirty}
          onDiscard={() => {
            save.reset();
            form.reset();
          }}
        />,
      )}
      <PageBody>
        <CorrectionAlerts patient={patient} canResolve />
        <form
          id={FORM_ID}
          noValidate
          className="flex flex-col gap-gutter-lg"
          onSubmit={form.handleSubmit((v) => save.mutate(toUpdate(patient)(v)))}
        >
          <FormProblem
            error={save.error}
            onReload={() => {
              save.reset();
              onReload();
            }}
          />
          <PatientFields form={form} dobRefused={isDobRefused(save.error, form.watch())} />
        </form>
      </PageBody>
    </>
  );
}
