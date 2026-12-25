import type { Appointment, AppointmentStatus } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Badge } from "../../../components/ui/badge";
import { useAppointmentText } from "../use-appointment-text";

const TONE = {
  scheduled: "info",
  arrived: "success",
  completed: "success",
  cancelled: "error",
  no_show: "error",
} as const satisfies Record<AppointmentStatus, string>;

/** The status and, while someone has to decide about it, why. `today` is the clinic's day. */
export function AppointmentStatusBadge({
  appointment,
  today,
}: {
  appointment: Appointment;
  today: string;
}) {
  const { t } = useTranslation("appointments");
  const text = useAppointmentText();
  const { status, arrivedAt, attentionReason, clinicDate } = appointment;
  const isOverdue = status === "scheduled" && clinicDate < today;
  const reason = isOverdue ? "overdue" : attentionReason;
  return (
    <div className="flex flex-wrap gap-1.5">
      <Badge variant={TONE[status]} dot className="tabular">
        {status === "arrived" && arrivedAt
          ? t("arrivedAt", { time: text.timeOn(clinicDate, arrivedAt) })
          : t(`status.${status}`)}
      </Badge>
      {reason ? (
        <Badge variant="warning" icon="flag">
          {t(`attention.${reason}`)}
        </Badge>
      ) : null}
    </div>
  );
}
