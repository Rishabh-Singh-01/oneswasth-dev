import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import { BackLink } from "../../components/BackLink";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { EditPatientForm, usePatient, usePatientText } from "../../features/patients";

export function EditPatientPage() {
  const { t } = useTranslation("patients");
  const { patientId = "" } = useParams();
  const patient = usePatient(patientId);
  const text = usePatientText();
  const bar = (actions?: ReactNode) => (
    <CommandBar
      leading={<BackLink to={`/patients/${patientId}`} label={t("backToProfile")} />}
      title={t("form.editTitle")}
      meta={patient.data ? `${patient.data.fullName} · ${text.number(patient.data)}` : undefined}
      actions={actions}
    />
  );
  if (patient.data) {
    return (
      <EditPatientForm patient={patient.data} bar={bar} onReload={() => void patient.refetch()} />
    );
  }
  return (
    <>
      {bar()}
      <PageBody>
        <QueryState query={patient}>{() => null}</QueryState>
      </PageBody>
    </>
  );
}
