import { useTranslation } from "react-i18next";
import { SettingsPanel, SettingsRow } from "../../../components/layout/SettingsPanel";
import type { RegistrationVisit } from "../use-registration-visit";
import { ClosedDayAlert } from "./ClosedDayAlert";
import { VisitFields } from "./VisitFields";

/** The registration form's last section: does the new patient see a doctor today? */
export function RegistrationVisitSection({ visit }: { visit: RegistrationVisit }) {
  const { t } = useTranslation("queue");
  const { board } = visit;
  if (!board) {
    return null; // The queue could not be read: registering still works.
  }
  if (board.closure) {
    return <ClosedDayAlert closure={board.closure} canReopen />;
  }
  return (
    <SettingsPanel>
      <SettingsRow title={t("today.title")} help={t("today.help")}>
        <VisitFields
          board={board}
          draft={visit.draft}
          modes={["queue", "arrived", "none"]}
          onChange={visit.change}
          tried={visit.tried}
        />
      </SettingsRow>
    </SettingsPanel>
  );
}
