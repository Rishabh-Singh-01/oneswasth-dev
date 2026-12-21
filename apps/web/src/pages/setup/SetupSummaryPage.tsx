import { useTranslation } from "react-i18next";
import { PageBody } from "../../components/layout/PageBody";
import { PageHeader } from "../../components/layout/PageHeader";
import { useMe } from "../../features/auth";
import { SetupChecklist } from "../../features/clinic";

export function SetupSummaryPage() {
  const { t } = useTranslation("clinic");
  const clinic = useMe().data?.clinic.name ?? "";
  return (
    <>
      <PageHeader title={t("setup.title")} description={t("setup.description", { clinic })} />
      <PageBody width="content">
        <SetupChecklist />
      </PageBody>
    </>
  );
}
