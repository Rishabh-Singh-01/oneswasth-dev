import { useTranslation } from "react-i18next";
import { TabItem, Tabs } from "../../../components/ui/tabs";
import { Section } from "./Section";

export function TabsSection() {
  const { t } = useTranslation("dev");
  return (
    <Section id="tabs" title={t("tabs.title")} note={t("tabs.note")}>
      <Tabs aria-label={t("tabs.title")}>
        <TabItem href="#tabs" active>
          {t("tabs.overview")}
        </TabItem>
        <TabItem href="#tabs" count={6}>
          {t("tabs.visits")}
        </TabItem>
        <TabItem
          href="#tabs"
          count={t("tabs.due")}
          countTone="warning"
          dirtyLabel={t("tabs.unsaved")}
        >
          {t("tabs.documents")}
        </TabItem>
      </Tabs>
    </Section>
  );
}
