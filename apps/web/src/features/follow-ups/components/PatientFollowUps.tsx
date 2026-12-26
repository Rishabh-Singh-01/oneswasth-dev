import { useTranslation } from "react-i18next";
import { LoadMore } from "../../../components/LoadMore";
import { QueryState } from "../../../components/QueryState";
import { Card, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { usePatientFollowUps } from "../api";
import type { FollowUpOptions } from "../follow-up-form";
import { CreateFollowUpButton } from "./CreateFollowUpButton";
import type { FollowUpPatient } from "./CreateFollowUpDialog";
import { FollowUpNote } from "./FollowUpNote";
import { FollowUpRows } from "./FollowUpRows";

/** The Follow-ups tab of a patient's profile. */
export function PatientFollowUps({
  patient,
  options,
}: {
  patient: FollowUpPatient;
  options: FollowUpOptions | undefined;
}) {
  const { t } = useTranslation("followUps");
  const query = usePatientFollowUps(patient.id);
  const followUps = query.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Card>
      <CardHeader
        actions={<CreateFollowUpButton variant="secondary" start={{ patient }} options={options} />}
      >
        <CardTitle>{t("patient.title")}</CardTitle>
        <CardDescription>{t("patient.help")}</CardDescription>
      </CardHeader>
      <QueryState
        query={query}
        keepData
        isEmpty={() => followUps.length === 0}
        empty={{
          icon: "event_repeat",
          title: t("patient.emptyTitle"),
          body: t("patient.emptyBody"),
        }}
      >
        {() => (
          <>
            <FollowUpRows followUps={followUps} options={options} />
            <FollowUpNote />
          </>
        )}
      </QueryState>
      <LoadMore query={query} summary={t("showing", { count: followUps.length })} />
    </Card>
  );
}
