import { type ClinicResponse, formatIndianMobile, formatIndianPhone } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Icon } from "../../../components/ui/icon";
import { Detail, DetailsCard, Value } from "./ClinicDetails";

/** Reception and WhatsApp numbers, the reminder channel and the map link, read-only. */
export function ContactView({ clinic }: { clinic: ClinicResponse }) {
  const { t } = useTranslation("clinic");
  const { settings: s } = clinic;
  return (
    <DetailsCard title={t("contact.title")}>
      <Detail label={t("contact.receptionPhone")} tabular>
        <Value value={s.receptionPhoneE164 && formatIndianPhone(s.receptionPhoneE164)} />
      </Detail>
      <Detail label={t("contact.whatsapp")} tabular>
        <Value value={s.whatsappNumberE164 && formatIndianMobile(s.whatsappNumberE164)} />
      </Detail>
      <Detail label={t("contact.channel")}>
        {t(`reminderChannels.${s.defaultReminderChannel}`)}
      </Detail>
      <Detail label={t("contact.locationLabel")}>
        {s.locationUrl ? (
          <a
            className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-primary hover:underline"
            href={s.locationUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("contact.locationOpen")}
            <Icon name="open_in_new" size="sm" />
          </a>
        ) : (
          <Value value={undefined} />
        )}
      </Detail>
    </DetailsCard>
  );
}
