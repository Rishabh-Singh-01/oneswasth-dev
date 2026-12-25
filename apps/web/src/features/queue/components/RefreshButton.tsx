import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/button";
import { rejoin, useLiveStatus } from "../../../lib/realtime";

/** Reads the queue again by hand. It spins only for its own click, not for every live update. */
export function RefreshButton({ onRefresh }: { onRefresh: () => Promise<unknown> }) {
  const { t } = useTranslation("queue");
  const offline = useLiveStatus() === "offline";
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      leadingIcon="refresh"
      loading={busy}
      disabled={offline}
      onClick={() => {
        setBusy(true);
        rejoin();
        void onRefresh().finally(() => setBusy(false));
      }}
    >
      {t("refresh")}
    </Button>
  );
}
