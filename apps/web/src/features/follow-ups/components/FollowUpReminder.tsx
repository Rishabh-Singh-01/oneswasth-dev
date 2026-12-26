import type { FollowUp, ReminderChannel } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Icon } from "../../../components/ui/icon";
import { useClinicTime } from "../../auth";

const ICON = {
  whatsapp: "chat",
  sms: "sms",
  phone: "call",
  none: "notifications_off",
} as const satisfies Record<ReminderChannel, string>;

/** The chosen channel and the last phone call. It never says that something was sent. */
export function FollowUpReminder({ followUp }: { followUp: FollowUp }) {
  const { t } = useTranslation("followUps");
  const { date } = useClinicTime();
  const { reminderChannel: channel, lastCall } = followUp;
  return (
    <div className="text-body-sm text-on-surface-variant">
      <p className="flex items-center gap-1.5 whitespace-nowrap">
        <Icon name={ICON[channel]} size="sm" />
        {t(`channel.${channel}`)}
      </p>
      {lastCall ? (
        <p className="mt-0.5 whitespace-nowrap tabular">
          {t("call.last", { outcome: t(`call.${lastCall.outcome}`), date: date(lastCall.at) })}
        </p>
      ) : null}
    </div>
  );
}
