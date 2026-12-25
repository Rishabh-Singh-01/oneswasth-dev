import type { ExpectedAppointment } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { RadioCard, RadioCardGroup } from "../../../components/ui/radio-card";
import { useVisitText } from "../use-visit-text";

/** Someone who has an appointment today: did they come for it? */
export function AppointmentQuestion({
  appointments,
  value,
  onChange,
}: {
  /** Theirs today that have not arrived, by time. */
  appointments: readonly ExpectedAppointment[];
  /** The one they came for; empty: something else. */
  value: string;
  onChange: (appointment: ExpectedAppointment | undefined) => void;
}) {
  const { t } = useTranslation("queue");
  const text = useVisitText();
  const [first, ...more] = appointments;
  if (!first) {
    return null;
  }
  const facts = (a: ExpectedAppointment) => ({ time: text.time(a.startsAt), doctor: a.doctorName });
  return (
    <RadioCardGroup
      stacked
      legend={
        more.length > 0
          ? t("add.appointments", { count: appointments.length })
          : t("add.appointment", facts(first))
      }
      description={t("add.cameForIt")}
    >
      {appointments.map((a) => (
        <RadioCard
          key={a.id}
          name="appointment"
          value={a.id}
          checked={value === a.id}
          onChange={() => onChange(a)}
          title={more.length > 0 ? t("add.yesAt", facts(a)) : t("add.yes")}
          description={t("add.yesHelp")}
        />
      ))}
      <RadioCard
        name="appointment"
        value=""
        checked={value === ""}
        onChange={() => onChange(undefined)}
        title={t("add.no")}
        description={t("add.noHelp")}
      />
    </RadioCardGroup>
  );
}
