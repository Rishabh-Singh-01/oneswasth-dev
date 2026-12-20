import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { PageBody } from "../../components/layout/PageBody";
import { PageHeader } from "../../components/layout/PageHeader";
import { QueryState } from "../../components/QueryState";
import { Badge } from "../../components/ui/badge";
import { Card } from "../../components/ui/card";
import { TabItem, Tabs } from "../../components/ui/tabs";
import {
  ClinicProfileView,
  ContactView,
  HolidaysCard,
  useClinic,
  useHours,
  WeeklyHoursView,
} from "../../features/clinic";
import {
  DoctorsTable,
  ReceptionistsTable,
  useDoctors,
  useReceptionists,
} from "../../features/staff";

const TABS = ["profile", "hours", "contact", "doctors", "reception"] as const;
type Tab = (typeof TABS)[number];
const isTab = (v: string | null): v is Tab => TABS.some((t) => t === v);

function HoursTab() {
  const hours = useHours();
  const clinic = useClinic();
  return (
    <>
      <QueryState query={hours}>{(h) => <WeeklyHoursView hours={h} />}</QueryState>
      <QueryState query={clinic}>
        {(c) => <HolidaysCard timezone={c.timezone} readOnly />}
      </QueryState>
    </>
  );
}

function DoctorsTab() {
  const { t } = useTranslation("staff");
  const doctors = useDoctors();
  return (
    <Card>
      <QueryState
        query={doctors}
        isEmpty={(d) => d.items.length === 0}
        empty={{ icon: "stethoscope", title: t("doctors.emptyTitle") }}
      >
        {(d) => <DoctorsTable doctors={d.items} readOnly />}
      </QueryState>
    </Card>
  );
}

function ReceptionTab() {
  const { t } = useTranslation("staff");
  const people = useReceptionists();
  return (
    <Card>
      <QueryState
        query={people}
        isEmpty={(r) => r.items.length === 0}
        empty={{ icon: "badge", title: t("receptionists.emptyTitle") }}
      >
        {(r) => <ReceptionistsTable people={r.items} readOnly />}
      </QueryState>
    </Card>
  );
}

/** The clinic's settings as doctors and receptionists see them: every tab, nothing editable. */
export function ClinicSettingsPage() {
  const { t } = useTranslation(["clinic", "nav"]);
  const [params] = useSearchParams();
  const requested = params.get("tab");
  const tab: Tab = isTab(requested) ? requested : "profile";
  const clinic = useClinic();
  return (
    <>
      <PageHeader
        title={t("nav:items.clinicSettings")}
        description={t("clinic:viewOnlyNote")}
        status={
          <Badge variant="neutral" icon="visibility">
            {t("clinic:viewOnly")}
          </Badge>
        }
      />
      <PageBody width="settings">
        <Tabs aria-label={t("clinic:tabs.label")}>
          {TABS.map((id) => (
            <TabItem key={id} asChild active={id === tab}>
              <Link to={`?tab=${id}`} replace>
                {t(`clinic:tabs.${id}`)}
              </Link>
            </TabItem>
          ))}
        </Tabs>
        {tab === "profile" ? (
          <QueryState query={clinic}>{(c) => <ClinicProfileView clinic={c} />}</QueryState>
        ) : null}
        {tab === "contact" ? (
          <QueryState query={clinic}>{(c) => <ContactView clinic={c} />}</QueryState>
        ) : null}
        {tab === "hours" ? <HoursTab /> : null}
        {tab === "doctors" ? <DoctorsTab /> : null}
        {tab === "reception" ? <ReceptionTab /> : null}
      </PageBody>
    </>
  );
}
