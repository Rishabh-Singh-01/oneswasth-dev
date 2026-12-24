import type { PatientDetail } from "@oneswasth/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { SettingsPanel, SettingsRow } from "../../../components/layout/SettingsPanel";
import { Icon } from "../../../components/ui/icon";
import { usePatientText } from "../use-patient-text";

function Fact({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <dt className="text-body-sm text-on-surface-variant">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line break-words font-medium">{children}</dd>
    </div>
  );
}

/** The registration details, read-only. */
export function PatientOverview({
  patient,
  viewOnly,
}: {
  patient: PatientDetail;
  viewOnly: boolean;
}) {
  const { t } = useTranslation("patients");
  const text = usePatientText();
  const none = t("profile.notGiven");
  const age = text.age(patient);
  const ageDob =
    patient.dob && age ? t("profile.ageWithDob", { age, dob: text.date(patient.dob) }) : age;
  const help = (
    <>
      {t("profile.registrationHelp")}
      {viewOnly ? (
        <span className="mt-gutter-lg flex items-center gap-1.5">
          <Icon name="visibility" size="sm" />
          {t("profile.viewOnly")}
        </span>
      ) : null}
    </>
  );
  return (
    <SettingsPanel>
      <SettingsRow title={t("profile.registration")} help={help} className="md:grid-cols-1">
        <dl className="grid gap-gutter-lg md:grid-cols-2">
          <Fact label={t("form.fullName")}>{patient.fullName}</Fact>
          <Fact label={t("profile.number")}>{text.number(patient)}</Fact>
          <Fact label={t("profile.ageDob")}>{ageDob ?? none}</Fact>
          <Fact label={t("form.gender")}>{text.gender(patient) ?? none}</Fact>
          <Fact label={t("form.mobile")}>{text.mobile(patient) ?? none}</Fact>
          <Fact label={t("columns.registered")}>
            {t("profile.registeredBy", {
              date: text.date(patient.registeredAt),
              name: patient.registeredBy,
            })}
          </Fact>
          <Fact label={t("form.additionalContact")} className="md:col-span-2">
            {patient.additionalContact ?? none}
          </Fact>
        </dl>
      </SettingsRow>
    </SettingsPanel>
  );
}
