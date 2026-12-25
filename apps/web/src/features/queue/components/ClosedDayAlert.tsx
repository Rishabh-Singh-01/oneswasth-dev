import type { ClinicDayClosure } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { errorKey } from "../../../lib/api/client";
import { useOffline } from "../../../lib/realtime";
import { showToast } from "../../../lib/toast";
import { whenSaved } from "../../../lib/when-saved";
import { useReopenDay } from "../api";
import { useVisitText } from "../use-visit-text";

/** Shown while the day is closed; one click opens it again. */
export function ClosedDayAlert({
  closure,
  canReopen,
}: {
  closure: ClinicDayClosure;
  /** Reception only. */
  canReopen: boolean;
}) {
  const { t } = useTranslation(["queue", "errors"]);
  const text = useVisitText();
  const reopen = useReopenDay();
  const offline = useOffline();
  return (
    <Alert
      variant="info"
      icon="lock_clock"
      title={t("queue:day.closedTitle", {
        time: text.time(closure.closedAt),
        name: closure.closedBy,
      })}
      action={
        canReopen ? (
          <Button
            size="sm"
            variant="secondary"
            loading={reopen.isPending}
            disabled={offline}
            onClick={() =>
              whenSaved(reopen.mutateAsync(closure.id), () =>
                showToast({ message: t("queue:toast.dayReopened") }),
              )
            }
          >
            {t("queue:day.reopen")}
          </Button>
        ) : undefined
      }
    >
      {reopen.error ? t(errorKey(reopen.error)) : t("queue:day.closedBody")}
    </Alert>
  );
}
