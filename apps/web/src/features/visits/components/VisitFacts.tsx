import type { VisitDetail } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { StatStrip } from "../../../components/StatStrip";
import { formatDuration } from "../../../lib/format";
import { useServerNow } from "../../../lib/use-now";
import { useClinicTime } from "../use-clinic-time";

/** Since when the visit has the status it has. Checked in is always shown, so not repeated here. */
const SINCE = {
  registered: undefined,
  waiting: { label: "facts.waitingSince", at: "waitingAt" },
  consulting: { label: "facts.consultingSince", at: "consultingAt" },
  completed: { label: "facts.completedAt", at: "completedAt" },
  cancelled: { label: "facts.cancelledAt", at: "cancelledAt" },
} as const;

/** The facts of a visit in one strip. */
export function VisitFacts({ visit, receivedAt }: { visit: VisitDetail; receivedAt: number }) {
  const { t } = useTranslation(["visits", "queue"]);
  const { timeOn } = useClinicTime();
  const now = useServerNow(visit.serverTime, receivedAt);
  const since = SINCE[visit.status];
  const at = since && visit[since.at];
  const minutes = at ? Math.max(0, Math.floor((now - Date.parse(at)) / 60_000)) : 0;
  const isOpen = visit.status === "waiting" || visit.status === "consulting";
  return (
    <StatStrip
      label={t("visits:facts.label")}
      stats={[
        {
          label: t("visits:facts.doctor"),
          value: visit.doctorName ?? t("visits:facts.noDoctor"),
        },
        { label: t("visits:facts.type"), value: t(`queue:type.${visit.type}`) },
        {
          label: t("visits:facts.checkedIn"),
          value: timeOn(visit.clinicDate, visit.registeredAt),
        },
        ...(since && at
          ? [
              {
                label: t(`visits:${since.label}`),
                value: timeOn(visit.clinicDate, at),
                sub: isOpen ? formatDuration(minutes) : undefined,
              },
            ]
          : []),
        {
          label: t("visits:facts.reason"),
          value: visit.reason ?? t("visits:facts.notGiven"),
        },
        ...(visit.status === "cancelled"
          ? [
              {
                label: t("visits:facts.cancelReason"),
                value: visit.cancelReason ?? t("visits:facts.notGiven"),
              },
            ]
          : []),
      ]}
    />
  );
}
