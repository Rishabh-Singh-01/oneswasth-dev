import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { BackLink } from "../../components/BackLink";
import { CommandBar } from "../../components/layout/CommandBar";
import { RegisterPatientForm } from "../../features/patients";
import {
  AddToQueueButton,
  TodayVisitResult,
  TodayVisitSection,
  useTodayVisit,
} from "../../features/queue";

/** Registers a patient and, usually, adds them to a doctor's queue. */
export function RegisterPatientPage() {
  const { t } = useTranslation("patients");
  const navigate = useNavigate();
  const today = useTodayVisit();
  return (
    <RegisterPatientForm
      extras={{
        section: <TodayVisitSection today={today} />,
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
          leading={<BackLink to="/patients" label={t("back")} />}
          title={t("form.title")}
          meta={t("form.meta")}
          actions={actions}
        />
      )}
    />
  );
}
