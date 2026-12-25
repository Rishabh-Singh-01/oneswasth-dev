import { useTranslation } from "react-i18next";
import { SpotlightCard } from "../../../components/SpotlightCard";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { ToastBar } from "../../../components/ui/toast";
import { Sample, Section } from "./Section";

export function QueueSection() {
  const { t } = useTranslation("dev");
  return (
    <Section id="queue" title={t("queue.title")}>
      <Sample label={t("queue.spotlight")}>
        <SpotlightCard
          name={t("misc.person")}
          eyebrow={
            <Badge variant="info" dot>
              {t("queue.consulting")}
            </Badge>
          }
          facts={t("queue.facts")}
          aside={<p className="text-body-sm">{t("queue.aside")}</p>}
          actions={<Button leadingIcon="check_circle">{t("queue.complete")}</Button>}
        />
      </Sample>
      <Sample label={t("queue.toast")}>
        <div className="flex flex-col items-start gap-gutter-md">
          <ToastBar action={{ label: t("queue.undo"), onClick: () => undefined }}>
            {t("queue.done")}
          </ToastBar>
          <ToastBar tone="error">{t("queue.failed")}</ToastBar>
        </div>
      </Sample>
    </Section>
  );
}
