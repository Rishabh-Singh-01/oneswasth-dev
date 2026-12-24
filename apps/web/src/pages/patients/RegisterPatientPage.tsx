import { useTranslation } from "react-i18next";
import { BackLink } from "../../components/BackLink";
import { CommandBar } from "../../components/layout/CommandBar";
import { RegisterPatientForm } from "../../features/patients";

export function RegisterPatientPage() {
  const { t } = useTranslation("patients");
  return (
    <RegisterPatientForm
      bar={(actions) => (
        <CommandBar
          leading={<BackLink to="/patients" label={t("back")} />}
          title={t("form.title")}
          meta={t("form.meta")}
          actions={actions}
        />
      )}
    />
  );
}
