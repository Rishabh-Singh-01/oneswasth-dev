import { useTranslation } from "react-i18next";
import { PageBody } from "../../components/layout/PageBody";
import { PageHeader } from "../../components/layout/PageHeader";
import { Alert } from "../../components/ui/alert";
import { SetupChecklist } from "../../features/clinic";

export function SetupSummaryPage() {
  const { t } = useTranslation(["clinic", "nav"]);
  return (
    <>
      <PageHeader title={t("nav:items.setupSummary")} description={t("clinic:setup.description")} />
      <PageBody width="settings">
        <SetupChecklist />
        <Alert variant="info">{t("clinic:setup.permissionNote")}</Alert>
      </PageBody>
    </>
  );
}
