import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import {
  ClinicStatusBadge,
  HolidaysCard,
  HoursCard,
  useClinic,
  useHours,
} from "../../features/clinic";

export function HoursPage() {
  const { t } = useTranslation("clinic");
  const hours = useHours();
  const clinic = useClinic();
  const bar = (actions?: ReactNode) => (
    <CommandBar
      title={t("hours.title")}
      status={<ClinicStatusBadge />}
      meta={t("hours.meta")}
      actions={actions}
    />
  );
  const holidays = (
    <QueryState query={clinic}>{(c) => <HolidaysCard timezone={c.timezone} />}</QueryState>
  );
  if (hours.data) {
    return (
      <HoursCard hours={hours.data} bar={bar} onReload={() => void hours.refetch()}>
        {holidays}
      </HoursCard>
    );
  }
  return (
    <>
      {bar()}
      <PageBody>
        <QueryState query={hours}>{() => null}</QueryState>
        {holidays}
      </PageBody>
    </>
  );
}
