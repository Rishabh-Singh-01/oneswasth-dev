import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { Button } from "../../components/ui/button";
import { Icon } from "../../components/ui/icon";
import { useHours } from "../../features/clinic";
import { DoctorEditor, useDoctor } from "../../features/staff";

export function DoctorDetailPage() {
  const { t } = useTranslation("staff");
  const { doctorId = "" } = useParams();
  const doctor = useDoctor(doctorId);
  const hours = useHours();
  const back = (
    <Button asChild variant="ghost" size="sm" className="w-8.5 px-0">
      <Link to="/setup/doctors" aria-label={t("doctors.all")}>
        <Icon name="arrow_back" />
      </Link>
    </Button>
  );
  // Rendered from data alone, so a failed background refetch never throws the drafts away.
  if (doctor.data && hours.data) {
    return (
      <DoctorEditor
        key={doctor.data.id}
        doctor={doctor.data}
        hours={hours.data.weekly}
        back={back}
        onReload={() => void doctor.refetch()}
      />
    );
  }
  return (
    <>
      <CommandBar title={t("doctor.title")} leading={back} />
      <PageBody>
        <QueryState query={doctor}>
          {() => <QueryState query={hours}>{() => null}</QueryState>}
        </QueryState>
      </PageBody>
    </>
  );
}
