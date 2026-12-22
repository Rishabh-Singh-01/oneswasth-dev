import { useTranslation } from "react-i18next";
import { Badge } from "../../../components/ui/badge";
import { useSetup } from "../api";

/** Whether the clinic is live, beside the title of every owner page. */
export function ClinicStatusBadge() {
  const { t } = useTranslation("clinic");
  const status = useSetup().data?.status;
  if (!status) {
    return null;
  }
  const active = status === "active";
  return (
    <Badge variant={active ? "success" : "warning"} dot>
      {t(active ? "clinicStatus.active" : "clinicStatus.inactive")}
    </Badge>
  );
}
