import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { BackLink } from "../../components/BackLink";
import { CommandBar } from "../../components/layout/CommandBar";
import { RegisterPatientForm } from "../../features/patients";
import {
  AddToQueueButton,
  RegistrationVisitAdded,
  RegistrationVisitResult,
  RegistrationVisitSection,
  useRegistrationVisit,
  ViewQueueLink,
} from "../../features/queue";

/** Registers a patient and, usually, adds them to a doctor's queue. */
export function RegisterPatientPage() {
  const { t } = useTranslation(["patients", "queue"]);
  const navigate = useNavigate();
  const visit = useRegistrationVisit();
  const { mode } = visit.draft;
  return (
    <RegisterPatientForm
      extras={{
        section: <RegistrationVisitSection visit={visit} />,
        submitLabel: mode === "none" ? undefined : t(`queue:today.submit.${mode}`),
        added: <RegistrationVisitAdded visit={visit} />,
        addedAction: <ViewQueueLink visit={visit} />,
        result: <RegistrationVisitResult visit={visit} />,
        validate: visit.validate,
        onRegistered: visit.onRegistered,
        reset: visit.reset,
        matchAction: (match) => (
          <AddToQueueButton patient={match} usePatient onAdded={() => void navigate("/queue")} />
        ),
      }}
      bar={(actions) => (
        <CommandBar
          leading={<BackLink to="/patients" label={t("patients:back")} />}
          title={t("patients:form.title")}
          meta={t("patients:form.meta")}
          actions={actions}
        />
      )}
    />
  );
}
