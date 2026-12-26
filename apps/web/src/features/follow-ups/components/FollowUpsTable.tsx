import { type FollowUp, formatIndianMobile, formatPatientNumber } from "@oneswasth/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { Avatar } from "../../../components/ui/avatar";
import { Button } from "../../../components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../../components/ui/table";
import { bookingOf, openVisitOf } from "../follow-up";
import type { FollowUpOptions } from "../follow-up-form";
import { useFollowUpActions } from "../use-follow-up-actions";
import { FollowUpDue } from "./FollowUpDue";
import { FollowUpMenu } from "./FollowUpMenu";
import { FollowUpReminder } from "./FollowUpReminder";
import { FollowUpText } from "./FollowUpText";
import { FollowUpWhereabouts } from "./FollowUpWhereabouts";
import { LogCallMenu } from "./LogCallMenu";
import { WithFollowUpDialogs } from "./WithFollowUpDialogs";

type FollowUpsTableProps = {
  followUps: readonly FollowUp[];
  options: FollowUpOptions | undefined;
  onBook: (followUp: FollowUp) => void;
  /** The queue's own button. */
  addToQueue: (followUp: FollowUp) => ReactNode;
};

function PatientCell({ patient }: Pick<FollowUp, "patient">) {
  return (
    <div className="flex items-center gap-gutter-md">
      <Avatar name={patient.fullName} size="sm" tone="soft" />
      <div className="min-w-0">
        <Link
          to={`/patients/${patient.id}`}
          className="font-semibold text-on-surface hover:text-primary"
        >
          {patient.fullName}
        </Link>
        <p className="text-body-sm text-on-surface-variant tabular">
          {patient.mobileE164
            ? formatIndianMobile(patient.mobileE164)
            : formatPatientNumber(patient.patientNumber)}
        </p>
      </div>
    </div>
  );
}

/** Reception's list: who should come back, and what can be done about it. */
export function FollowUpsTable({ followUps, options, onBook, addToQueue }: FollowUpsTableProps) {
  const { t } = useTranslation("followUps");
  const actions = useFollowUpActions();
  const navigate = useNavigate();
  const isWaiting = (f: FollowUp) => f.status === "active" && !openVisitOf(f) && !bookingOf(f);
  return (
    <WithFollowUpDialogs followUps={followUps} options={options} actions={actions}>
      {(open) => (
        <Table>
          <TableHeader>
            <tr>
              <TableHead>{t("columns.due")}</TableHead>
              <TableHead>{t("columns.patient")}</TableHead>
              <TableHead>{t("columns.instructions")}</TableHead>
              <TableHead>{t("columns.reminder")}</TableHead>
              <TableHead className="text-right">{t("columns.actions")}</TableHead>
            </tr>
          </TableHeader>
          <TableBody>
            {followUps.map((f) => (
              <TableRow key={f.id}>
                <TableCell>
                  <FollowUpDue followUp={f} />
                </TableCell>
                <TableCell>
                  <PatientCell patient={f.patient} />
                </TableCell>
                <TableCell className="max-w-80">
                  <FollowUpText followUp={f} />
                </TableCell>
                <TableCell>
                  <FollowUpReminder followUp={f} />
                </TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-gutter-xs">
                    {f.status === "active" && f.reminderChannel === "phone" ? (
                      <LogCallMenu followUp={f} actions={actions} />
                    ) : null}
                    <FollowUpWhereabouts followUp={f} />
                    {isWaiting(f) ? (
                      <>
                        <Button
                          variant="ghost"
                          size="xs"
                          disabled={actions.offline}
                          aria-label={t("actions.named", {
                            action: t("actions.book"),
                            name: f.patient.fullName,
                          })}
                          onClick={() => onBook(f)}
                        >
                          {t("actions.book")}
                        </Button>
                        {f.dueState === "upcoming" ? null : addToQueue(f)}
                      </>
                    ) : null}
                    {f.status === "active" ? null : (
                      <Button asChild variant="ghost" size="xs">
                        <Link
                          to={`/patients/${f.patient.id}`}
                          aria-label={t("actions.named", {
                            action: t("actions.openProfile"),
                            name: f.patient.fullName,
                          })}
                        >
                          {t("actions.openProfile")}
                        </Link>
                      </Button>
                    )}
                    <FollowUpMenu
                      followUp={f}
                      actions={actions}
                      onEdit={options && (() => open("edit", f))}
                      onOpenProfile={() => void navigate(`/patients/${f.patient.id}`)}
                      onCancel={() => open("cancel", f)}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </WithFollowUpDialogs>
  );
}
