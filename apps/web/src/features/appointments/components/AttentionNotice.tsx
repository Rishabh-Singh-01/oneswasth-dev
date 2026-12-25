import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { useAttentionList } from "../api";
import { attentionOf } from "../appointment-list";
import { useAppointmentText } from "../use-appointment-text";

/** Above the day: how many appointments of any day need a decision; a single one is named. */
export function AttentionNotice({
  count,
  today,
  href,
}: {
  count: number;
  /** Today at the clinic. */
  today: string;
  /** The list of them. */
  href: string;
}) {
  const { t } = useTranslation("appointments");
  const text = useAppointmentText();
  const isOne = count === 1;
  const list = useAttentionList({ enabled: isOne });
  const only = isOne ? list.data?.pages[0]?.items[0] : undefined;
  const reason = only && attentionOf(only, today);
  if (count === 0) {
    return null;
  }
  return (
    <Alert
      variant="warning"
      icon="event_busy"
      title={t("attention.notice", { count })}
      action={
        <Button asChild variant="secondary" size="sm">
          <Link to={href} replace>
            {t("attention.review")}
          </Link>
        </Button>
      }
    >
      {only && reason
        ? t("attention.noticeOne", {
            name: only.patient.fullName,
            when: text.dayAndTime(only, today),
            doctor: only.doctorName,
            reason: t(`attention.${reason}`),
          })
        : t("attention.noticeHelp")}
    </Alert>
  );
}
