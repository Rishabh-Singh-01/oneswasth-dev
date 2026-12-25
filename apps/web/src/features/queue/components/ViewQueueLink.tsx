import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button } from "../../../components/ui/button";
import type { RegistrationVisit } from "../use-registration-visit";

/** From the registration to the queue the new patient is in. */
export function ViewQueueLink({ visit }: { visit: RegistrationVisit }) {
  const { t } = useTranslation("queue");
  return visit.visit ? (
    <Button asChild variant="secondary" size="sm">
      <Link to="/queue">{t("today.viewQueue")}</Link>
    </Button>
  ) : null;
}
