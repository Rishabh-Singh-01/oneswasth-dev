import { useTranslation } from "react-i18next";
import { PageBody } from "../../components/layout/PageBody";
import { PageHeader } from "../../components/layout/PageHeader";
import { QueryState } from "../../components/QueryState";
import { HolidaysCard, HoursCard, SetupBanner, useClinic, useHours } from "../../features/clinic";

export function HoursPage() {
  const { t } = useTranslation("clinic");
  const hours = useHours();
  const clinic = useClinic();
  return (
    <>
      <PageHeader title={t("hours.title")} description={t("hours.description")} />
      <PageBody width="content">
        <SetupBanner note={t("hours.bannerNote")} />
        <QueryState query={hours}>
          {(h) => <HoursCard hours={h} onReload={() => void hours.refetch()} />}
        </QueryState>
        <QueryState query={clinic}>{(c) => <HolidaysCard timezone={c.timezone} />}</QueryState>
      </PageBody>
    </>
  );
}
