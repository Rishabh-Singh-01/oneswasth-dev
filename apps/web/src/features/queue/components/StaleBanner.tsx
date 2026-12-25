import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { rejoin, retryConnection, useLiveStatus } from "../../../lib/realtime";
import { showToast } from "../../../lib/toast";

/** Says plainly that the page may be old, or that nothing can be saved, and offers a refresh. */
export function StaleBanner({
  query,
  body,
}: {
  query: { isError: boolean; isFetching: boolean; refetch: () => unknown };
  /** What to be careful with until then. Default: the order of the queue. */
  body?: string;
}) {
  const { t } = useTranslation(["queue", "common"]);
  const status = useLiveStatus();
  if (status === "offline") {
    return (
      <Alert
        variant="error"
        icon="wifi_off"
        title={t("queue:live.offlineTitle")}
        action={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              if (!retryConnection()) {
                showToast({ tone: "error", message: t("queue:live.offlineTitle") });
              }
            }}
          >
            {t("common:retry")}
          </Button>
        }
      >
        {t("queue:live.offlineBody")}
      </Alert>
    );
  }
  if (status !== "stale" && !query.isError) {
    return null;
  }
  return (
    <Alert
      variant="warning"
      icon="sync_problem"
      title={t("queue:live.staleTitle")}
      action={
        <Button
          size="sm"
          variant="secondary"
          leadingIcon="refresh"
          loading={query.isFetching}
          onClick={() => {
            rejoin();
            void query.refetch();
          }}
        >
          {t("queue:live.refresh")}
        </Button>
      }
    >
      {body ?? t("queue:live.staleBody")}
    </Alert>
  );
}
