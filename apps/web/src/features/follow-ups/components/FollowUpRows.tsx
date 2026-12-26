import type { FollowUp } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Avatar } from "../../../components/ui/avatar";
import { Button } from "../../../components/ui/button";
import type { FollowUpOptions } from "../follow-up-form";
import { useFollowUpActions } from "../use-follow-up-actions";
import { FollowUpDue } from "./FollowUpDue";
import { FollowUpMenu } from "./FollowUpMenu";
import { FollowUpText } from "./FollowUpText";
import { FollowUpWhereabouts } from "./FollowUpWhereabouts";
import { WithFollowUpDialogs } from "./WithFollowUpDialogs";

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
  const { t } = useTranslation("followUps");
  const actions = useFollowUpActions();
  return (
    <WithFollowUpDialogs followUps={followUps} options={options} actions={actions}>
      {(open) => (
        <ul className="divide-y divide-outline-variant">
          {followUps.map((f) => {
            const { patient } = f;
            const named = (action: string) =>
              t("actions.named", { action, name: patient.fullName });
            return (
              <li
                key={f.id}
                className="flex flex-wrap items-center gap-x-gutter-lg gap-y-gutter-sm px-gutter-xl py-gutter-lg"
              >
                {withPatient ? <Avatar name={patient.fullName} size="sm" tone="soft" /> : null}
                <div className="w-30 shrink-0">
                  <FollowUpDue followUp={f} />
                </div>
                <div className="min-w-60 flex-1">
                  {withPatient ? (
                    <Link
                      to={`/patients/${patient.id}`}
                      className="font-semibold text-on-surface hover:text-primary"
                    >
                      {patient.fullName}
                    </Link>
                  ) : null}
                  <FollowUpText followUp={f} />
                </div>
                <div className="ml-auto flex items-center gap-gutter-xs">
                  <FollowUpWhereabouts followUp={f} />
                  {f.status === "active" ? (
                    <Button
                      variant="ghost"
                      size="xs"
                      disabled={actions.offline || !options}
                      aria-label={named(t("actions.edit"))}
                      onClick={() => open("edit", f)}
                    >
                      {t("actions.edit")}
                    </Button>
                  ) : null}
                  {withPatient ? (
                    <Button asChild variant="secondary" size="xs">
                      <Link
                        to={`/patients/${patient.id}`}
                        aria-label={named(t("actions.openProfile"))}
                      >
                        {t("actions.openProfile")}
                      </Link>
                    </Button>
                  ) : null}
                  <FollowUpMenu
                    followUp={f}
                    actions={actions}
                    ownDoctorId={options?.ownDoctorId}
                    onCancel={() => open("cancel", f)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </WithFollowUpDialogs>
  );
}
