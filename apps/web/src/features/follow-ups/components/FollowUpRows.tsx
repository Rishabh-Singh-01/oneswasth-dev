import type { FollowUp } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Avatar } from "../../../components/ui/avatar";
import { Button } from "../../../components/ui/button";
import type { FollowUpOptions } from "../follow-up-form";
import { useAgeGender } from "../use-age-gender";
import { type FollowUpActions, useFollowUpActions } from "../use-follow-up-actions";
import { FollowUpDue } from "./FollowUpDue";
import { FollowUpMenu } from "./FollowUpMenu";
import { FollowUpReminder } from "./FollowUpReminder";
import { FollowUpText } from "./FollowUpText";
import { FollowUpWhereabouts } from "./FollowUpWhereabouts";
import { type OpenFollowUpDialog, WithFollowUpDialogs } from "./WithFollowUpDialogs";

/** Whose it is, and whether they are at the clinic. */
function PatientLine({ followUp }: { followUp: FollowUp }) {
  const ageGender = useAgeGender();
  const { patient } = followUp;
  return (
    <p className="flex flex-wrap items-center gap-x-gutter-sm">
      <Link
        to={`/patients/${patient.id}`}
        className="font-semibold text-on-surface hover:text-primary"
      >
        {patient.fullName}
      </Link>
      <span className="text-body-sm text-on-surface-variant">{ageGender(patient)}</span>
      <FollowUpWhereabouts followUp={followUp} sayConsulting />
    </p>
  );
}

type FollowUpRowProps = {
  followUp: FollowUp;
  actions: FollowUpActions;
  options: FollowUpOptions | undefined;
  withPatient: boolean;
  open: OpenFollowUpDialog;
};

function RowActions({ followUp, actions, options, withPatient, open }: FollowUpRowProps) {
  const { t } = useTranslation("followUps");
  const { id, fullName: name } = followUp.patient;
  return (
    <div className="ml-auto flex items-center gap-gutter-xs">
      {withPatient ? null : <FollowUpWhereabouts followUp={followUp} />}
      {followUp.status === "active" ? (
        <Button
          variant="ghost"
          size="xs"
          disabled={actions.offline || !options}
          aria-label={t("actions.named", { action: t("actions.edit"), name })}
          onClick={() => open("edit", followUp)}
        >
          {t("actions.edit")}
        </Button>
      ) : null}
      {withPatient ? (
        <Button asChild variant="secondary" size="xs">
          <Link
            to={`/patients/${id}`}
            aria-label={t("actions.named", { action: t("actions.openProfile"), name })}
          >
            {t("actions.openProfile")}
          </Link>
        </Button>
      ) : null}
      <FollowUpMenu
        followUp={followUp}
        actions={actions}
        ownDoctorId={options?.ownDoctorId}
        onCancel={() => open("cancel", followUp)}
      />
    </div>
  );
}

function FollowUpRow(props: FollowUpRowProps) {
  const { followUp, withPatient } = props;
  return (
    <li className="flex flex-wrap items-center gap-x-gutter-lg gap-y-gutter-sm px-gutter-xl py-gutter-lg">
      {withPatient ? <Avatar name={followUp.patient.fullName} tone="soft" /> : null}
      <div className="w-30 shrink-0">
        <FollowUpDue followUp={followUp} />
      </div>
      <div className="min-w-60 flex-1">
        {withPatient ? <PatientLine followUp={followUp} /> : null}
        <FollowUpText followUp={followUp} withDoctor={!withPatient} />
        <FollowUpReminder followUp={followUp} />
      </div>
      <RowActions {...props} />
    </li>
  );
}

/** Follow-ups as a plain list: a doctor's own (with the patient), or one patient's. */
export function FollowUpRows({
  followUps,
  options,
  withPatient = false,
}: {
  followUps: readonly FollowUp[];
  options: FollowUpOptions | undefined;
  withPatient?: boolean;
}) {
  const actions = useFollowUpActions();
  return (
    <WithFollowUpDialogs followUps={followUps} options={options} actions={actions}>
      {(open) => (
        <ul className="divide-y divide-outline-variant">
          {followUps.map((f) => (
            <FollowUpRow
              key={f.id}
              followUp={f}
              actions={actions}
              options={options}
              withPatient={withPatient}
              open={open}
            />
          ))}
        </ul>
      )}
    </WithFollowUpDialogs>
  );
}
