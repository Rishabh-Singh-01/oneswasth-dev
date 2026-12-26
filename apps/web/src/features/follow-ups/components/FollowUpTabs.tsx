import { type FollowUpCounts, FollowUpView } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { TabItem, Tabs } from "../../../components/ui/tabs";

/** Due and overdue, upcoming, completed, cancelled. Only the active ones are counted. */
export function FollowUpTabs({
  view,
  counts,
  hrefOf,
}: {
  view: FollowUpView;
  counts: FollowUpCounts | undefined;
  hrefOf: (view: FollowUpView) => string;
}) {
  const { t } = useTranslation("followUps");
  const count = {
    due: counts && counts.overdue + counts.dueToday,
    upcoming: counts?.upcoming,
    completed: undefined,
    cancelled: undefined,
  };
  return (
    <Tabs aria-label={t("tabs.label")}>
      {FollowUpView.options.map((v) => (
        <TabItem
          key={v}
          asChild
          active={v === view}
          {...(count[v] === undefined ? {} : { count: count[v] })}
          countTone={v === "due" && counts?.overdue ? "warning" : "default"}
        >
          <Link to={hrefOf(v)} replace>
            {t(`tabs.${v}`)}
          </Link>
        </TabItem>
      ))}
    </Tabs>
  );
}
