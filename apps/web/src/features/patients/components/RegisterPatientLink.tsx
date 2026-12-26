import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button } from "../../../components/ui/button";
import { Icon } from "../../../components/ui/icon";
import { patientKeys } from "../query-keys";

/**
 * Opens the registration form, started with what was `typed` in the search. The text travels in the
 * query cache: only in memory, and cleared at sign-out. The URL and the browser's history (which it
 * saves to disk) must not hold a name or a mobile (SEC-PHI-1).
 */
export function RegisterPatientLink({
  typed,
  search = "",
}: {
  typed: string;
  /** What the registration page should know: a query string, without anything about the person. */
  search?: string;
}) {
  const { t } = useTranslation("patients");
  const qc = useQueryClient();
  return (
    <Button asChild size="sm">
      <Link
        to={{ pathname: "/patients/new", search }}
        onClick={() => qc.setQueryData(patientKeys.typed(), typed)}
      >
        <Icon name="person_add" size="md" />
        {t("register")}
      </Link>
    </Button>
  );
}
