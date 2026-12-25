import { useTranslation } from "react-i18next";
import { Icon } from "../../../components/ui/icon";
import { useLiveStatus } from "../../../lib/realtime";
import { useVisitText } from "../use-visit-text";

const DOT = { live: "bg-success", reconnecting: "bg-warning", stale: "bg-warning" } as const;

/** Whether the queue on screen follows the clinic, and when it was last read. */
export function LiveIndicator({ updatedAt }: { updatedAt: number }) {
  const { t } = useTranslation("queue");
  const text = useVisitText();
  const status = useLiveStatus();
  const time = updatedAt ? text.time(new Date(updatedAt).toISOString()) : "";
  return (
    <span
      role="status"
      className="mr-gutter-xs inline-flex items-center gap-1.5 text-body-sm text-on-surface-variant tabular"
    >
      {status === "offline" ? (
        <Icon name="wifi_off" size="sm" className="text-error" />
      ) : (
        <span aria-hidden="true" className={`size-1.5 rounded-full ${DOT[status]}`} />
      )}
      {t(`live.${status}`, { time })}
    </span>
  );
}
