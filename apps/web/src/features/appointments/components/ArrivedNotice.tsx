import type { Appointment } from "@oneswasth/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";

/**
 * Who has just arrived, with the button that adds them to a queue: their row has moved to another
 * tab. Gone once they are in a queue, or the arrival is undone.
 */
export function ArrivedNotice({
  appointment,
  addToQueue,
}: {
  appointment: Appointment | undefined;
  addToQueue: (appointment: Appointment) => ReactNode;
}) {
  const { t } = useTranslation("appointments");
  if (appointment?.status !== "arrived" || appointment.visit?.status !== "registered") {
    return null;
  }
  return (
    <Alert
      variant="info"
      icon="how_to_reg"
      title={t("arrival.title", { name: appointment.patient.fullName })}
      action={addToQueue(appointment)}
    >
      {t("arrival.body")}
    </Alert>
  );
}
