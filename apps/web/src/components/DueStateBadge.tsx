import type { FollowUpDueState } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Badge } from "./ui/badge";

const TONE = {
  overdue: "error",
  due_today: "warning",
  upcoming: "info",
} as const satisfies Record<FollowUpDueState, string>;

/** Where an active follow-up stands today. */
export function DueStateBadge({ state }: { state: FollowUpDueState }) {
  const { t } = useTranslation("followUps");
  return (
    <Badge variant={TONE[state]} dot>
      {t(`due.${state}`)}
    </Badge>
  );
}
