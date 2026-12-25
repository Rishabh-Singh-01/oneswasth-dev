import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { ClinicStatusBadge, HolidaysCard, HoursCard, useHours } from "../../features/clinic";

export function HoursPage() {
  const { t } = useTranslation("clinic");
  const hours = useHours();
  const bar = (actions?: ReactNode) => (
    <CommandBar
      title={t("hours.title")}
      status={<ClinicStatusBadge />}
      meta={t("hours.meta")}
      actions={actions}
    />
  );
  const holidays = <HolidaysCard />;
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
        <QueryState query={hours} />
        {/* Not while loading: the card would start again, with its dialog, once the hours are in. */}
        {hours.isError ? holidays : null}
      </PageBody>
    </>
  );
}
