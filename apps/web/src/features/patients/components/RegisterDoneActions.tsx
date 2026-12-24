import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button } from "../../../components/ui/button";
import { Icon } from "../../../components/ui/icon";

/** The command bar's right side once the patient is registered. */
export function RegisterDoneActions({
  patientId,
  onAnother,
}: {
  patientId: string;
  onAnother: () => void;
}) {
  const { t } = useTranslation("patients");
  return (
    <>
      <span className="mr-gutter-xs inline-flex items-center gap-1.5 text-body-sm text-on-success-container">
        <Icon name="check_circle" size="sm" className="text-success" />
        {t("done.state")}
      </span>
      <Button variant="secondary" size="sm" leadingIcon="person_add" autoFocus onClick={onAnother}>
        {t("done.another")}
      </Button>
      <Button asChild size="sm">
        <Link to={`/patients/${patientId}`}>
          {t("done.open")}
          <Icon name="arrow_forward" size="md" />
        </Link>
      </Button>
    </>
  );
}
