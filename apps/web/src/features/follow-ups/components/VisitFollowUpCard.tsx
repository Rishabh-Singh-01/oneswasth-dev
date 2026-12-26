import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { QueryState } from "../../../components/QueryState";
import { Button } from "../../../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../../../components/ui/card";
import { Icon } from "../../../components/ui/icon";
import { usePatientFollowUps } from "../api";
import type { DoctorChoice, FollowUpOptions } from "../follow-up-form";
import { CreateFollowUpButton } from "./CreateFollowUpButton";
import type { FollowUpPatient } from "./CreateFollowUpDialog";
import { FollowUpDue } from "./FollowUpDue";
import { FollowUpReminder } from "./FollowUpReminder";
import { FollowUpText } from "./FollowUpText";

/** What was planned in one visit. It is changed on the patient's profile. */
export function VisitFollowUpCard({
  patient,
  visitId,
  doctor,
  canAdd,
  options,
}: {
  patient: FollowUpPatient;
  visitId: string;
  /** The visit's own. */
  doctor: DoctorChoice | undefined;
  canAdd: boolean;
  options: FollowUpOptions | undefined;
}) {
  const { t } = useTranslation("followUps");
  const query = usePatientFollowUps(patient.id, { visitId });
  const followUps = query.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Card>
      <CardHeader
        actions={
          canAdd ? (
            <CreateFollowUpButton
              variant="ghost"
              label={t("visit.add")}
              start={{ patient, visitId, doctor }}
              options={options}
            />
          ) : undefined
        }
      >
        <CardTitle>{t("visit.title")}</CardTitle>
      </CardHeader>
      <QueryState query={query} keepData>
        {() => (
          <CardBody className="flex flex-col gap-gutter-lg">
            {followUps.length === 0 ? (
              <p className="text-body-sm text-on-surface-variant">{t("visit.none")}</p>
            ) : (
              <ul className="flex flex-col gap-gutter-lg">
                {followUps.map((f) => (
                  <li key={f.id} className="flex flex-col gap-gutter-sm">
                    <FollowUpDue followUp={f} />
                    <FollowUpText followUp={f} />
                    <FollowUpReminder followUp={f} />
                  </li>
                ))}
              </ul>
            )}
            <p className="flex items-center gap-1.5 text-body-sm text-on-surface-variant">
              <Icon name="info" size="sm" />
              {t("visit.note")}
            </p>
            <Button asChild variant="ghost" size="sm" className="-ml-gutter-md self-start">
              <Link to={`/patients/${patient.id}?tab=followUps`}>
                {t("visit.manage")}
                <Icon name="arrow_forward" size="md" />
              </Link>
            </Button>
          </CardBody>
        )}
      </QueryState>
    </Card>
  );
}
