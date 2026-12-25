import { devResources } from "@oneswasth/shared/i18n/dev";
import { useTranslation } from "react-i18next";
import { i18n } from "../../i18n";
import { AlertsSection } from "./catalog/AlertsSection";
import { AppointmentsSection } from "./catalog/AppointmentsSection";
import { BadgesSection } from "./catalog/BadgesSection";
import { ButtonsSection } from "./catalog/ButtonsSection";
import { CardsSection } from "./catalog/CardsSection";
import { DialogSection } from "./catalog/DialogSection";
import { FormsSection } from "./catalog/FormsSection";
import { LayoutSection } from "./catalog/LayoutSection";
import { MiscSection } from "./catalog/MiscSection";
import { QueueSection } from "./catalog/QueueSection";
import { TableSection } from "./catalog/TableSection";
import { TabsSection } from "./catalog/TabsSection";
import { TokensSection } from "./catalog/TokensSection";
import { WorkspaceSection } from "./catalog/WorkspaceSection";

/** The catalog brings its own texts, so they are not in the initial bundle (PERF-WEB-1). */
function loadCatalogTexts() {
  for (const lng of ["en", "hi"] as const) {
    if (!i18n.hasResourceBundle(lng, "dev")) {
      i18n.addResourceBundle(lng, "dev", devResources[lng]);
    }
  }
}

/** The design-system catalog: every primitive, layout part, variant and state. Dev-only route. */
export function ComponentsPage() {
  loadCatalogTexts();
  const { t } = useTranslation("dev");
  return (
    <main className="flex flex-col gap-section p-section pb-24">
      <div className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg">{t("title")}</h1>
        <p className="text-body-md text-on-surface-variant">{t("intro")}</p>
      </div>
      <TokensSection />
      <ButtonsSection />
      <BadgesSection />
      <AlertsSection />
      <FormsSection />
      <CardsSection />
      <TableSection />
      <TabsSection />
      <DialogSection />
      <MiscSection />
      <LayoutSection />
      <WorkspaceSection />
      <QueueSection />
      <AppointmentsSection />
    </main>
  );
}
