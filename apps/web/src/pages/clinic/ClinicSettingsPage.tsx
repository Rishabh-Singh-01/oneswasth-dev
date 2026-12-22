import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { Alert } from "../../components/ui/alert";
import { Badge } from "../../components/ui/badge";
import { TabItem, Tabs } from "../../components/ui/tabs";
import {
  ClinicProfileView,
  ContactView,
  HolidaysView,
  useClinic,
  useHours,
  WeeklyHoursView,
} from "../../features/clinic";
import { StaffList, useDoctors, useReceptionists } from "../../features/staff";

const TABS = ["profile", "contact", "hours", "staff"] as const;
type Tab = (typeof TABS)[number];
const isTab = (v: string | null): v is Tab => TABS.some((t) => t === v);

function HoursTab() {
  const hours = useHours();
  const clinic = useClinic();
  return (
    <>
      <QueryState query={hours}>{(h) => <WeeklyHoursView hours={h} />}</QueryState>
      <QueryState query={clinic}>{(c) => <HolidaysView timezone={c.timezone} />}</QueryState>
    </>
  );
}

function StaffTab() {
  const doctors = useDoctors();
  const receptionists = useReceptionists();
  return (
    <QueryState query={doctors}>
      {(d) => (
        <QueryState query={receptionists}>
          {(r) => <StaffList doctors={d.items} receptionists={r.items} />}
        </QueryState>
      )}
    </QueryState>
  );
}

/** The clinic's information as doctors and receptionists see it: every tab, nothing editable. */
export function ClinicSettingsPage() {
  const { t } = useTranslation(["clinic", "nav"]);
  const [params] = useSearchParams();
  const requested = params.get("tab");
  const tab: Tab = isTab(requested) ? requested : "profile";
  const clinic = useClinic();
  return (
    <>
      <CommandBar
        title={t("clinic:viewOnlyTitle")}
        status={
          <Badge variant="neutral" icon="visibility">
            {t("clinic:viewOnly")}
          </Badge>
        }
        tabs={
          <Tabs aria-label={t("clinic:tabs.label")}>
            {TABS.map((id) => (
              <TabItem key={id} asChild active={id === tab}>
                <Link to={`?tab=${id}`} replace>
                  {t(`clinic:tabs.${id}`)}
                </Link>
              </TabItem>
            ))}
          </Tabs>
        }
      />
      <PageBody>
        <Alert variant="info">
          <span className="text-body-sm">{t("clinic:viewOnlyNote")}</span>
        </Alert>
        {tab === "profile" ? (
          <QueryState query={clinic}>{(c) => <ClinicProfileView clinic={c} />}</QueryState>
        ) : null}
        {tab === "contact" ? (
          <QueryState query={clinic}>{(c) => <ContactView clinic={c} />}</QueryState>
        ) : null}
        {tab === "hours" ? <HoursTab /> : null}
        {tab === "staff" ? <StaffTab /> : null}
      </PageBody>
    </>
  );
}
