import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PageBody } from "../../components/layout/PageBody";
import { PageHeader } from "../../components/layout/PageHeader";
import { QueryState } from "../../components/QueryState";
import { Alert } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { ContactSupportDialog, ReceptionistsTable, useReceptionists } from "../../features/staff";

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
      <PageBody width="settings">
        <Alert variant="info">{t("receptionists.note")}</Alert>
        <Card>
          <QueryState
            query={receptionists}
            isEmpty={(r) => r.items.length === 0}
            empty={{
              icon: "badge",
              title: t("receptionists.emptyTitle"),
              body: t("receptionists.emptyBody"),
            }}
          >
            {(r) => <ReceptionistsTable people={r.items} />}
          </QueryState>
        </Card>
      </PageBody>
      <ContactSupportDialog open={adding} onOpenChange={setAdding} />
    </>
  );
}
