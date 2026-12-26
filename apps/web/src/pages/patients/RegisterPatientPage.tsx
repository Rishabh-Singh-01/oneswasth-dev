import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router";
import { BackLink } from "../../components/BackLink";
import { CommandBar } from "../../components/layout/CommandBar";
import { Button } from "../../components/ui/button";
import { RegisterPatientForm } from "../../features/patients";
import {
  AddToQueueButton,
  RegistrationVisitAdded,
  RegistrationVisitResult,
  RegistrationVisitSection,
  useRegistrationVisit,
  ViewQueueLink,
} from "../../features/queue";

/**
 * The booking this registration was opened from (`?for=appointment`, with its day and doctor), as a
 * link back to it, with or without a patient.
 */
function useBookingLink() {
  const [params] = useSearchParams();
  if (params.get("for") !== "appointment") {
    return undefined;
  }
  return (patientId?: string) => {
    const back = new URLSearchParams(params);
    back.delete("for");
    if (patientId) {
      back.set("book", patientId);
    }
    return { pathname: "/appointments", search: back.toString() };
  };
}

/** Registers a patient and, usually, adds them to a doctor's queue. */
export function RegisterPatientPage() {
  const { t } = useTranslation(["patients", "queue", "appointments"]);
  const navigate = useNavigate();
  const booking = useBookingLink();
  const visit = useRegistrationVisit({ suggest: !booking });
  const { mode } = visit.draft;
  const back = booking ? (
    <BackLink to={booking()} label={t("appointments:title")} />
  ) : (
    <BackLink to="/patients" label={t("patients:back")} />
  );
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
        next: booking
          ? (patient) => (
              <Button asChild size="sm">
                <Link to={booking(patient.id)}>{t("appointments:book.submit")}</Link>
              </Button>
            )
          : undefined,
        matchAction: (match) =>
          booking ? (
            <Button asChild variant="secondary" size="sm">
              <Link to={booking(match.id)}>{t("queue:add.usePatient")}</Link>
            </Button>
          ) : (
            <AddToQueueButton patient={match} usePatient onAdded={() => void navigate("/queue")} />
          ),
      }}
      bar={(actions) => (
        <CommandBar
          leading={back}
          title={t("patients:form.title")}
          meta={t("patients:form.meta")}
          actions={actions}
        />
      )}
    />
  );
}
