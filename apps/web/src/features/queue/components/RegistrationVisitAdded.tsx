import { useTranslation } from "react-i18next";
import { useBoard } from "../api";
import type { RegistrationVisit } from "../use-registration-visit";
import { useVisitText } from "../use-visit-text";

/** Where the new patient waits now, under "is registered". */
export function RegistrationVisitAdded({ visit: { visit } }: { visit: RegistrationVisit }) {
  const { t } = useTranslation("queue");
  const text = useVisitText();
  const board = useBoard().data;
  if (!visit) {
    return null;
  }
  const number = text.number(visit);
  if (visit.status !== "waiting") {
    return t("today.arrived", { number });
  }
  const doctor = visit.doctorName ?? "";
  const queue = board?.doctors.find((d) => d.doctorId === visit.doctorId)?.waiting ?? [];
  const rank = queue.findIndex((v) => v.id === visit.id) + 1;
  return rank > 0
    ? t("today.addedAt", { doctor, rank, number })
    : t("today.added", { doctor, number });
}
