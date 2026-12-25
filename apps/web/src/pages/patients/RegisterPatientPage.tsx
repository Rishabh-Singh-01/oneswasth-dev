import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { BackLink } from "../../components/BackLink";
import { CommandBar } from "../../components/layout/CommandBar";
import { RegisterPatientForm } from "../../features/patients";
import {
  AddToQueueButton,
  TodayVisitAdded,
  TodayVisitResult,
  TodayVisitSection,
  useTodayVisit,
  ViewQueueLink,
} from "../../features/queue";

/** Registers a patient and, usually, adds them to a doctor's queue. */
export function RegisterPatientPage() {
  const { t } = useTranslation(["patients", "queue"]);
  const navigate = useNavigate();
  const today = useTodayVisit();
  const { mode } = today.draft;
  return (
    <RegisterPatientForm
      extras={{
        section: <TodayVisitSection today={today} />,
        submitLabel: mode === "none" ? undefined : t(`queue:today.submit.${mode}`),
        added: <TodayVisitAdded today={today} />,
        addedAction: <ViewQueueLink today={today} />,
        result: <TodayVisitResult today={today} />,
        validate: today.validate,
        onRegistered: today.onRegistered,
        reset: today.reset,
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
