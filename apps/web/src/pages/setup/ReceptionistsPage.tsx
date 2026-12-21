import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PageBody } from "../../components/layout/PageBody";
import { PageHeader } from "../../components/layout/PageHeader";
import { QueryState } from "../../components/QueryState";
import { Button } from "../../components/ui/button";
import { SetupBanner } from "../../features/clinic";
import { ContactSupportDialog, ReceptionistsPanel, useReceptionists } from "../../features/staff";

export function ReceptionistsPage() {
  const { t } = useTranslation("staff");
  const receptionists = useReceptionists();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHeader
        title={t("receptionists.title")}
        description={t("receptionists.description")}
        actions={
          <Button leadingIcon="person_add" onClick={() => setAdding(true)}>
            {t("receptionists.add")}
          </Button>
        }
      />
      <PageBody width="content">
        <SetupBanner note={t("receptionists.bannerNote")} />
        <QueryState query={receptionists}>
          {(r) => <ReceptionistsPanel people={r.items} onAdd={() => setAdding(true)} />}
        </QueryState>
      </PageBody>
      <ContactSupportDialog kind="receptionist" open={adding} onOpenChange={setAdding} />
    </>
  );
}
