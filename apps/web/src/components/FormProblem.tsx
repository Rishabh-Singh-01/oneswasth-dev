import { useTranslation } from "react-i18next";
import { ApiError, errorKey } from "../lib/api/client";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";

/**
 * What a failed save says (FE-FORM-1). `stale_version` (someone else saved first) offers a reload
 * of the record; any other problem shows its message.
 */
export function FormProblem({
  error,
  onReload,
  className,
}: {
  error: unknown;
  onReload: () => void;
  className?: string;
}) {
  const { t } = useTranslation(["common", "errors"]);
  if (!error) {
    return null;
  }
  const stale = error instanceof ApiError && error.code === "stale_version";
  return (
    <Alert
      variant={stale ? "warning" : "error"}
      title={t(stale ? "common:staleTitle" : "common:saveFailedTitle")}
      className={className}
      action={
        stale ? (
          <Button size="sm" variant="secondary" leadingIcon="refresh" onClick={onReload}>
            {t("common:reload")}
          </Button>
        ) : undefined
      }
    >
      {t(errorKey(error))}
    </Alert>
  );
}
