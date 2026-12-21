import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { Section } from "./Section";

export function AlertsSection() {
  const { t } = useTranslation("dev");
  return (
    <Section id="alerts" title={t("alerts.title")} note={t("alerts.note")}>
      <Alert variant="info">{t("alerts.info")}</Alert>
      <Alert variant="progress" title={t("alerts.progressTitle")}>
        {t("alerts.progress")}
      </Alert>
      <Alert variant="success">{t("alerts.success")}</Alert>
      <Alert variant="warning" title={t("alerts.warningTitle")}>
        {t("alerts.warning")}
      </Alert>
      <Alert
        variant="error"
        title={t("alerts.errorTitle")}
        action={
          <Button size="sm" variant="secondary">
            {t("alerts.refresh")}
          </Button>
        }
      >
        {t("alerts.error")}
      </Alert>
    </Section>
  );
}
