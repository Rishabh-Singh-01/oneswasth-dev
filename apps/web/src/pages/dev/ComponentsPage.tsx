import { useTranslation } from "react-i18next";
import { AlertsSection } from "./catalog/AlertsSection";
import { BadgesSection } from "./catalog/BadgesSection";
import { ButtonsSection } from "./catalog/ButtonsSection";
import { CardsSection } from "./catalog/CardsSection";
import { DialogSection } from "./catalog/DialogSection";
import { FormsSection } from "./catalog/FormsSection";
import { LayoutSection } from "./catalog/LayoutSection";
import { MiscSection } from "./catalog/MiscSection";
import { TableSection } from "./catalog/TableSection";
import { TabsSection } from "./catalog/TabsSection";
import { TokensSection } from "./catalog/TokensSection";
import { WorkspaceSection } from "./catalog/WorkspaceSection";

/** The design-system catalog: every primitive, layout part, variant and state. Dev-only route. */
export function ComponentsPage() {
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
    </main>
  );
}
