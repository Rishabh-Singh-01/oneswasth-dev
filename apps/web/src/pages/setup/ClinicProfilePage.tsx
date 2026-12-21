import { useTranslation } from "react-i18next";
import { PageBody } from "../../components/layout/PageBody";
import { PageHeader } from "../../components/layout/PageHeader";
import { QueryState } from "../../components/QueryState";
import { ClinicProfileForm, SetupBanner, useClinic } from "../../features/clinic";

export function ClinicProfilePage() {
  const { t } = useTranslation("clinic");
  const clinic = useClinic();
  return (
    <>
      <PageHeader title={t("profile.title")} description={t("profile.description")} />
      <PageBody width="form">
        <SetupBanner note={t("profile.bannerNote")} />
        <QueryState query={clinic}>
          {(c) => <ClinicProfileForm clinic={c} onReload={() => void clinic.refetch()} />}
        </QueryState>
      </PageBody>
    </>
  );
}
