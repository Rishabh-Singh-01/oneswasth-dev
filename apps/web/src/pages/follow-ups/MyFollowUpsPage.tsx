import { useTranslation } from "react-i18next";
import { LoadMore } from "../../components/LoadMore";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { Card } from "../../components/ui/card";
import { useMe } from "../../features/auth";
import { useReminderChannel } from "../../features/clinic";
import {
  CreateFollowUpButton,
  FollowUpNote,
  FollowUpRows,
  FollowUpTabs,
  followUpOptions,
  useFollowUpFilters,
  useMyFollowUps,
} from "../../features/follow-ups";
import { StaleBanner, useDoctorChoices } from "../../features/queue";
import { findFollowUpPatient } from "./find-patient";

/** The follow-ups assigned to the signed-in doctor. */
export function MyFollowUpsPage() {
  const { t } = useTranslation("followUps");
  const { view, hrefOf } = useFollowUpFilters();
  const query = useMyFollowUps(view);
  const name = useMe().data?.user.fullName;
  const options = followUpOptions(useDoctorChoices(), useReminderChannel());
  const followUps = query.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <>
      <CommandBar
        title={t("mine.title")}
        meta={name ? t("mine.meta", { name }) : undefined}
        actions={<CreateFollowUpButton options={options} findPatient={findFollowUpPatient} />}
        tabs={<FollowUpTabs view={view} counts={query.data?.pages[0]?.counts} hrefOf={hrefOf} />}
      />
      <PageBody>
        {query.data ? <StaleBanner query={query} body={t("mine.stale")} /> : null}
        <Card>
          <QueryState
            query={query}
            keepData
            isEmpty={() => followUps.length === 0}
            empty={{ icon: "event_repeat", title: t("empty.title"), body: t("empty.mineBody") }}
          >
            {() => <FollowUpRows followUps={followUps} options={options} withPatient />}
          </QueryState>
          <LoadMore query={query} summary={t("showing", { count: followUps.length })} />
          {followUps.length > 0 ? <FollowUpNote /> : null}
        </Card>
      </PageBody>
    </>
  );
}
