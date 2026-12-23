import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { Button } from "../../components/ui/button";
import { ClinicStatusBadge } from "../../features/clinic";
import { ContactSupportDialog, ReceptionistsPanel, useReceptionists } from "../../features/staff";

export function ReceptionistsPage() {
  const { t } = useTranslation("staff");
  const receptionists = useReceptionists();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <CommandBar
        title={t("receptionists.title")}
        status={<ClinicStatusBadge />}
        meta={t("receptionists.meta")}
        actions={
          <Button size="sm" leadingIcon="person_add" onClick={() => setAdding(true)}>
            {t("receptionists.add")}
          </Button>
        }
      />
      <PageBody>
        <QueryState query={receptionists}>
          {(r) => <ReceptionistsPanel people={r.items} onAdd={() => setAdding(true)} />}
        </QueryState>
      </PageBody>
      <ContactSupportDialog kind="receptionist" open={adding} onOpenChange={setAdding} />
    </>
  );
}
