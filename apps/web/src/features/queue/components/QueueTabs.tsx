import type { QueueBoard } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { TabItem, Tabs } from "../../../components/ui/tabs";
import { waitingCount } from "../board";

/** All doctors, or one: the choice is in the URL (`?doctor=`). */
export function QueueTabs({
  board,
  doctorId,
}: {
  board: QueueBoard;
  doctorId?: string | undefined;
}) {
  const { t } = useTranslation("queue");
  return (
    <Tabs aria-label={t("tabs.label")}>
      <TabItem asChild active={!doctorId} count={waitingCount(board)}>
        <Link to="/queue" replace>
          {t("tabs.all")}
        </Link>
      </TabItem>
      {board.doctors.map((d) => (
        <TabItem key={d.doctorId} asChild active={d.doctorId === doctorId} count={d.waiting.length}>
          <Link to={`?doctor=${d.doctorId}`} replace>
            {d.fullName}
            {d.isActive && d.availability.status === "delayed" ? (
              <span className="-order-1 size-1.5 rounded-full bg-warning">
                <span className="sr-only">{t("availability.delayed")}</span>
              </span>
            ) : null}
          </Link>
        </TabItem>
      ))}
    </Tabs>
  );
}
