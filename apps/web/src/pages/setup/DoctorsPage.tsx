import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PageBody } from "../../components/layout/PageBody";
import { PageHeader } from "../../components/layout/PageHeader";
import { QueryState } from "../../components/QueryState";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { SetupBanner } from "../../features/clinic";
import { ContactSupportDialog, DoctorsList, useDoctors } from "../../features/staff";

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
      <PageBody width="content">
        <SetupBanner note={t("doctors.bannerNote")} />
        <Card>
          <QueryState
            query={doctors}
            isEmpty={(d) => d.items.length === 0}
            empty={{
              icon: "stethoscope",
              title: t("doctors.emptyTitle"),
              body: t("doctors.emptyBody"),
              action: (
                <Button leadingIcon="support_agent" onClick={() => setAdding(true)}>
                  {t("doctors.emptyAction")}
                </Button>
              ),
            }}
          >
            {(d) => <DoctorsList doctors={d.items} />}
          </QueryState>
        </Card>
      </PageBody>
      <ContactSupportDialog kind="doctor" open={adding} onOpenChange={setAdding} />
    </>
  );
}
