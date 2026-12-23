import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { Button } from "../../components/ui/button";
import { Icon } from "../../components/ui/icon";
import { TabItem, Tabs } from "../../components/ui/tabs";
import {
  CorrectionsList,
  PatientFinder,
  useOpenCorrections,
  usePatientCount,
} from "../../features/patients";

const TABS = ["all", "corrections"] as const;

function RegisterButton() {
  const { t } = useTranslation("patients");
  return (
    <Button asChild size="sm">
      <Link to="/patients/new">
        <Icon name="person_add" size="md" />
        {t("register")}
      </Link>
    </Button>
  );
}

/** Reception's patients: find or register someone, and work through suggested corrections. */
export function PatientListPage() {
  const { t } = useTranslation("patients");
  const [params] = useSearchParams();
  const tab = params.get("tab") === "corrections" ? "corrections" : "all";
  const count = usePatientCount().data?.count;
  const open = useOpenCorrections().data?.pages.reduce((n, p) => n + p.items.length, 0) ?? 0;
  return (
    <>
      <CommandBar
        title={t("title")}
        meta={count === undefined ? undefined : t("registered", { count })}
        actions={<RegisterButton />}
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
            title={t("list.title")}
            noMatchBody={t("list.noMatchReception")}
            register={<RegisterButton />}
          />
        )}
      </PageBody>
    </>
  );
}
