import type { FollowUp } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { DueStateBadge } from "../../../components/DueStateBadge";
import { Badge } from "../../../components/ui/badge";
import { useClinicTime } from "../../auth";
import { dayOf } from "../follow-up";

/** Where it stands, over the day it is due or was closed. */
export function FollowUpDue({ followUp }: { followUp: FollowUp }) {
  const { t } = useTranslation("followUps");
  const { date } = useClinicTime();
  const { status, dueState } = followUp;
  return (
    <div className="whitespace-nowrap">
      {status === "active" && dueState ? (
        <DueStateBadge state={dueState} />
      ) : (
        <Badge variant={status === "completed" ? "success" : "neutral"} dot>
          {t(`status.${status}`)}
        </Badge>
      )}
      <p className="mt-gutter-xs text-body-sm text-on-surface-variant tabular">
        {date(dayOf(followUp))}
      </p>
    </div>
  );
}
