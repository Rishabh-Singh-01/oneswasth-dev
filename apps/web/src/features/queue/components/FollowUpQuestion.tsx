import type { FollowUp } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { DueStateBadge } from "../../../components/DueStateBadge";
import { CheckboxCard } from "../../../components/ui/checkbox-card";
import { RadioCardGroup } from "../../../components/ui/radio-card";
import { useVisitText } from "../use-visit-text";

/** Someone who was asked to come back: is this visit for that? */
export function FollowUpQuestion({
  followUps,
  isChosen,
  onChange,
}: {
  followUps: readonly FollowUp[];
  isChosen: (followUp: FollowUp) => boolean;
  onChange: (followUp: FollowUp, chosen: boolean) => void;
}) {
  const { t } = useTranslation("queue");
  const text = useVisitText();
  if (followUps.length === 0) {
    return null;
  }
  return (
    <RadioCardGroup stacked legend={t("add.followUp")} description={t("add.followUpHelp")}>
      {followUps.map((f) => (
        <CheckboxCard
          key={f.id}
          name="followUp"
          checked={isChosen(f)}
          onChange={(e) => onChange(f, e.target.checked)}
          title={f.instructions ?? t("add.followUpUntitled")}
          description={
            <span className="mt-gutter-xs flex flex-wrap items-center gap-gutter-sm">
              {f.dueState ? <DueStateBadge state={f.dueState} /> : null}
              {[text.date(f.dueDate), f.assignedDoctorName].filter(Boolean).join(" · ")}
            </span>
          }
        />
      ))}
    </RadioCardGroup>
  );
}
