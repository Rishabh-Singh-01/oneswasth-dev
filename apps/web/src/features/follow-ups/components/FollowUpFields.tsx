import { FOLLOW_UP_INSTRUCTIONS_MAX, ReminderChannel } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Field, FieldShell } from "../../../components/ui/field";
import { Select } from "../../../components/ui/select";
import { Textarea } from "../../../components/ui/textarea";
import { useClinicTime } from "../../auth";
import {
  type DoctorChoice,
  type FollowUpDraft,
  isDueDateValid,
  lastDueDate,
} from "../follow-up-form";

/** Due date, reminder, doctor and instructions; shared by creating and editing. */
export function FollowUpFields({
  draft,
  onChange,
  doctors,
  today,
  dueDateBefore,
  hasMobile,
  tried,
}: {
  draft: FollowUpDraft;
  onChange: (change: Partial<FollowUpDraft>) => void;
  doctors: readonly DoctorChoice[];
  today: string;
  /** The date it had when the form opened: it may stay, also when it has passed. */
  dueDateBefore?: string | undefined;
  /** Undefined: not known, so nothing is said. */
  hasMobile: boolean | undefined;
  /** Someone tried to save: say what is missing. */
  tried: boolean;
}) {
  const { t } = useTranslation(["followUps", "common"]);
  const { date } = useClinicTime();
  const last = lastDueDate(today);
  const isValid = isDueDateValid(draft.dueDate, today, dueDateBefore);
  const needsMobile = draft.reminderChannel !== "none" && hasMobile === false;
  return (
    <>
      <div className="grid gap-gutter-lg sm:grid-cols-2">
        <Field
          label={t("followUps:form.dueDate")}
          type="date"
          tabular
          required
          min={today}
          max={last}
          value={draft.dueDate}
          onChange={(e) => onChange({ dueDate: e.target.value })}
          error={
            isValid || !(tried || draft.dueDate)
              ? undefined
              : t("followUps:form.dueDateRequired", { date: date(last) })
          }
        />
        <FieldShell
          label={t("followUps:form.reminder")}
          helper={needsMobile ? t("followUps:form.noMobile") : undefined}
        >
          {(a11y) => (
            <Select
              {...a11y}
              value={draft.reminderChannel}
              onChange={(e) => onChange({ reminderChannel: ReminderChannel.parse(e.target.value) })}
            >
              {ReminderChannel.options.map((channel) => (
                <option key={channel} value={channel}>
                  {channel === "phone"
                    ? t("followUps:form.phoneManual")
                    : t(`followUps:channel.${channel}`)}
                </option>
              ))}
            </Select>
          )}
        </FieldShell>
      </div>
      <FieldShell label={t("followUps:form.doctor")}>
        {(a11y) => (
          <Select
            {...a11y}
            value={draft.assignedDoctorId}
            onChange={(e) => onChange({ assignedDoctorId: e.target.value })}
          >
            <option value="">{t("followUps:form.nobody")}</option>
            {doctors.map((d) => (
              <option key={d.doctorId} value={d.doctorId}>
                {d.fullName}
              </option>
            ))}
          </Select>
        )}
      </FieldShell>
      <FieldShell label={t("followUps:form.instructions")} optionalLabel={t("common:optional")}>
        {(a11y) => (
          <Textarea
            {...a11y}
            rows={2}
            maxLength={FOLLOW_UP_INSTRUCTIONS_MAX}
            placeholder={t("followUps:form.instructionsPlaceholder")}
            value={draft.instructions}
            onChange={(e) => onChange({ instructions: e.target.value })}
          />
        )}
      </FieldShell>
    </>
  );
}
