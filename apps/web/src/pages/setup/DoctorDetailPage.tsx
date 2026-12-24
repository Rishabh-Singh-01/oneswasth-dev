import { useTranslation } from "react-i18next";
import { useParams } from "react-router";
import { BackLink } from "../../components/BackLink";
import { CommandBar } from "../../components/layout/CommandBar";
import { PageBody } from "../../components/layout/PageBody";
import { QueryState } from "../../components/QueryState";
import { useHours } from "../../features/clinic";
import { DoctorEditor, useDoctor } from "../../features/staff";

export function DoctorDetailPage() {
  const { t } = useTranslation("staff");
  const { doctorId = "" } = useParams();
  const doctor = useDoctor(doctorId);
  const hours = useHours();
  const back = <BackLink to="/setup/doctors" label={t("doctors.all")} />;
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
