import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { Badge } from "../../components/ui/badge";
import { SegmentedControl } from "../../components/ui/segmented-control";
import { TabItem, Tabs } from "../../components/ui/tabs";
import {
  CorrectionsList,
  PatientFinder,
  RegisterPatientLink,
  useOpenCorrections,
  usePatientCount,
} from "../../features/patients";
import { AddToQueueButton } from "../../features/queue";

const TABS = ["all", "corrections"] as const;

/** Reception's patients: find or register someone, and work through suggested corrections. */
export function PatientListPage() {
  const { t } = useTranslation("patients");
  const [text, setText] = useState("");
  const [params, setParams] = useSearchParams();
  const followUpDue = params.get("followUp") === "due";
  const tab = params.get("tab") === "corrections" ? "corrections" : "all";
  const count = usePatientCount().data?.count;
  const open = useOpenCorrections().data?.pages.reduce((n, p) => n + p.items.length, 0) ?? 0;
  return (
    <>
      <CommandBar
        title={t("title")}
        status={count === undefined ? null : <Badge>{t("registered", { count })}</Badge>}
        meta={t("listMeta")}
        actions={<RegisterPatientLink typed={text} />}
        tabs={
          <Tabs aria-label={t("tabs.label")}>
            {TABS.map((id) => (
              <TabItem
                key={id}
                asChild
                active={id === tab}
                {...(id === "corrections" && open > 0 ? { count: open } : {})}
                countTone="warning"
              >
                <Link to={id === "all" ? "/patients" : `?tab=${id}`} replace>
                  {t(`tabs.${id}`)}
                </Link>
              </TabItem>
            ))}
          </Tabs>
        }
      />
      <PageBody>
        {tab === "corrections" ? (
          <CorrectionsList />
        ) : (
          <PatientFinder
            text={text}
            onTextChange={setText}
            title={t(followUpDue ? "list.followUpDue" : "list.title")}
            followUpDue={followUpDue}
            withFollowUp
            filter={
              <SegmentedControl
                className="self-start"
                label={t("list.filter")}
                options={[
                  { value: "all", label: t("list.all") },
                  { value: "due", label: t("list.followUpDue") },
                ]}
                value={followUpDue ? "due" : "all"}
                onValueChange={(next) =>
                  setParams(next === "due" ? { followUp: "due" } : {}, { replace: true })
                }
              />
            }
            total={count}
            noMatchBody={t("list.noMatchReception")}
            register={<RegisterPatientLink typed={text} />}
            action={(patient) => <AddToQueueButton patient={patient} size="xs" />}
          />
        )}
      </PageBody>
    </>
  );
}
