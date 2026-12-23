import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { ClinicProfileForm, ClinicStatusBadge, useClinic } from "../../features/clinic";

export function ClinicProfilePage() {
  const { t } = useTranslation("clinic");
  const clinic = useClinic();
  const bar = (actions?: ReactNode) => (
    <CommandBar
      title={t("profile.title")}
      status={<ClinicStatusBadge />}
      meta={t("profile.meta")}
      actions={actions}
    />
  );
  if (clinic.data) {
    return (
      <ClinicProfileForm clinic={clinic.data} bar={bar} onReload={() => void clinic.refetch()} />
    );
  }
  return (
    <>
      {bar()}
      <PageBody>
        <QueryState query={clinic}>{() => null}</QueryState>
      </PageBody>
    </>
  );
}
