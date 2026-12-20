import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PageBody } from "../../components/layout/PageBody";
import { PageHeader } from "../../components/layout/PageHeader";
import { QueryState } from "../../components/QueryState";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { ContactSupportDialog, DoctorsTable, useDoctors } from "../../features/staff";

export function DoctorsPage() {
  const { t } = useTranslation("staff");
  const doctors = useDoctors();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHeader
        title={t("doctors.title")}
        description={t("doctors.description")}
        actions={
          <Button leadingIcon="person_add" onClick={() => setAdding(true)}>
            {t("doctors.add")}
          </Button>
        }
      />
      <PageBody width="settings">
        <Card>
          <QueryState
            query={doctors}
            isEmpty={(d) => d.items.length === 0}
            empty={{
              icon: "stethoscope",
              title: t("doctors.emptyTitle"),
              body: t("doctors.emptyBody"),
            }}
          >
            {(d) => <DoctorsTable doctors={d.items} />}
          </QueryState>
        </Card>
      </PageBody>
      <ContactSupportDialog open={adding} onOpenChange={setAdding} />
    </>
  );
}
