import type { QueueBoard } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { StatStrip } from "../../../components/StatStrip";
import { takesPatients, waitingCount } from "../board";
import { useVisitText } from "../use-visit-text";

const NONE = "—";

/** The whole clinic's day in one row. */
export function QueueStats({ board, now }: { board: QueueBoard; now: number }) {
  const { t } = useTranslation("queue");
  const text = useVisitText();
  const waiting = waitingCount(board);
  const consulting = board.doctors.filter((d) => d.consulting).length;
  const seen = board.finished.filter((v) => v.status === "completed").length;
  const active = board.doctors.filter((d) => d.isActive);
  const longest = board.doctors
    .flatMap((d) => d.waiting)
    .map((v) => ({ name: v.patient.fullName, since: v.waitingAt ?? v.registeredAt }))
    .sort((a, b) => a.since.localeCompare(b.since))[0];
  return (
    <StatStrip
      label={t("stats.label")}
      stats={[
        { label: t("stats.waiting"), value: waiting },
        { label: t("stats.consulting"), value: consulting },
        {
          label: t("stats.onDuty"),
          value: active.filter(takesPatients).length,
          sub: t("stats.ofDoctors", { count: active.length }),
        },
        {
          label: t("stats.longestWait"),
          value: longest ? text.minutes(longest.since, now) : NONE,
          sub: longest?.name,
        },
      ]}
      progress={{
        label: t("stats.seen"),
        done: seen,
        total: seen + waiting + consulting + board.arrived.length,
      }}
    />
  );
}
