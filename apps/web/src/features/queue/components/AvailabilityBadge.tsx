import type { Availability } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Badge } from "../../../components/ui/badge";

const TONE = {
  available: "success",
  delayed: "warning",
  temporarily_unavailable: "neutral",
  absent: "neutral",
} as const satisfies Record<Availability, string>;

export function AvailabilityBadge({ status }: { status: Availability }) {
  const { t } = useTranslation("queue");
  return (
    <Badge variant={TONE[status]} dot>
      {t(`availability.${status}`)}
    </Badge>
  );
}
