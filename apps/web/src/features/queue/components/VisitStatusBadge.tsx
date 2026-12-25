import type { VisitStatus } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Badge } from "../../../components/ui/badge";

const TONE = {
  registered: "neutral",
  waiting: "warning",
  consulting: "info",
  completed: "success",
  cancelled: "error",
} as const satisfies Record<VisitStatus, string>;

export function VisitStatusBadge({ status }: { status: VisitStatus }) {
  const { t } = useTranslation("queue");
  return (
    <Badge variant={TONE[status]} dot>
      {t(`status.${status}`)}
    </Badge>
  );
}
