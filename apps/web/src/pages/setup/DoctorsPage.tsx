import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { isSetupMode, useMe } from "../../features/auth";
import { ClinicStatusBadge } from "../../features/clinic";
import { AvailabilityBadge, useAvailability } from "../../features/queue";
import { ContactSupportDialog, DoctorsList, useDoctors } from "../../features/staff";

export function DoctorsPage() {
  const { t } = useTranslation("staff");
  const doctors = useDoctors();
  const [adding, setAdding] = useState(false);
  const me = useMe().data;
  // While the clinic is being set up nobody sees patients yet.
  const today = useAvailability({ enabled: Boolean(me && !isSetupMode(me)) }).data;
  const availability = (doctorId: string) => {
    const now = today?.items.find((a) => a.doctorId === doctorId);
    return now ? <AvailabilityBadge status={now.status} /> : null;
  };
  return (
    <>
      <CommandBar
        title={t("doctors.title")}
        status={<ClinicStatusBadge />}
        meta={t("doctors.meta")}
        actions={
          <Button size="sm" leadingIcon="person_add" onClick={() => setAdding(true)}>
            {t("doctors.add")}
          </Button>
        }
      />
      <PageBody>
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
            {(d) => <DoctorsList doctors={d.items} availability={availability} />}
          </QueryState>
        </Card>
      </PageBody>
      <ContactSupportDialog kind="doctor" open={adding} onOpenChange={setAdding} />
    </>
  );
}
