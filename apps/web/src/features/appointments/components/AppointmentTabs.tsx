import type { Appointment } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { TabItem, Tabs } from "../../../components/ui/tabs";
import { DAY_TABS, inTab } from "../appointment-list";
import type { AppointmentFilters } from "../use-appointment-filters";

/** The day by status, and what needs a decision on any day. */
export function AppointmentTabs({
  items,
  attentionCount,
  filters,
}: {
  /** The day's appointments, of the chosen doctor. */
  items: readonly Appointment[];
  attentionCount: number;
  filters: AppointmentFilters;
}) {
  const { t } = useTranslation("appointments");
  return (
    <Tabs aria-label={t("tabs.label")}>
      {DAY_TABS.map((tab) => (
        <TabItem key={tab} asChild active={filters.tab === tab} count={inTab(items, tab).length}>
          <Link to={filters.href({ tab: tab === "scheduled" ? undefined : tab })} replace>
            {t(`tabs.${tab}`)}
          </Link>
        </TabItem>
      ))}
      <TabItem
        asChild
        active={filters.tab === "attention"}
        count={attentionCount}
        countTone={attentionCount > 0 ? "warning" : "default"}
      >
        <Link to={filters.href({ tab: "attention" })} replace>
          {t("tabs.attention")}
        </Link>
      </TabItem>
    </Tabs>
  );
}
