import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { PageBody } from "../../components/layout/PageBody";
import { PageHeader } from "../../components/layout/PageHeader";
import { QueryState } from "../../components/QueryState";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { useHours } from "../../features/clinic";
import {
  DoctorProfileForm,
  DoctorScheduleCard,
  DoctorStatusDialog,
  useDoctor,
} from "../../features/staff";

export function DoctorDetailPage() {
  const { t } = useTranslation(["staff", "common"]);
  const { doctorId = "" } = useParams();
  const doctor = useDoctor(doctorId);
  const hours = useHours();
  const [action, setAction] = useState<"deactivate" | "reactivate" | null>(null);
  const reload = () => void doctor.refetch();
  return (
    <QueryState query={doctor}>
      {(d) => {
        const active = d.status === "active";
        return (
          <>
            <PageHeader
              title={d.fullName}
              description={d.specialization}
              status={
                <Badge variant={active ? "success" : "neutral"} dot>
                  {t(`staff:status.${d.status}`)}
                </Badge>
              }
              actions={
                <>
                  <Button asChild variant="secondary">
                    <Link to="/setup/doctors">{t("staff:doctors.all")}</Link>
                  </Button>
                  <Button
                    variant={active ? "danger" : "primary"}
                    onClick={() => setAction(active ? "deactivate" : "reactivate")}
                  >
                    {t(active ? "staff:deactivate.button" : "staff:reactivate.button")}
                  </Button>
                </>
              }
            />
            <PageBody width="settings">
              <DoctorProfileForm doctor={d} onReload={reload} />
              <QueryState query={hours}>
                {(h) => <DoctorScheduleCard doctor={d} clinicHours={h.weekly} onReload={reload} />}
              </QueryState>
            </PageBody>
            <DoctorStatusDialog doctor={d} action={action} onClose={() => setAction(null)} />
          </>
        );
      }}
    </QueryState>
  );
}
