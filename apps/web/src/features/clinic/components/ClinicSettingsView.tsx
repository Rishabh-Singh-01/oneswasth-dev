import type {
  ClinicHoursResponse,
  ClinicResponse,
  IndianPhoneE164,
  MobileE164,
} from "@oneswasth/shared";
import { formatIndianMobile, formatIndianPhone } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import {
  Card,
  CardBody,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../../components/ui/card";
import { formatTimeOfDay, formatWeekday } from "../../../lib/format";

function Detail({ label, value }: { label: string; value: string | undefined }) {
  const { t } = useTranslation("clinic");
  return (
    <div className="flex flex-col gap-gutter-xs">
      <dt className="text-label-sm text-on-surface-variant">{label}</dt>
      <dd className="text-body-md">{value || t("notSet")}</dd>
    </div>
  );
}

const landline = (v: string | undefined) =>
  v ? formatIndianPhone(v as IndianPhoneE164) : undefined;
const mobile = (v: string | undefined) => (v ? formatIndianMobile(v as MobileE164) : undefined);

/** The clinic's profile, read-only (for doctors and receptionists). */
export function ClinicProfileView({ clinic }: { clinic: ClinicResponse }) {
  const { t } = useTranslation("clinic");
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("profile.title")}</CardTitle>
        <CardDescription>{t("viewOnlyNote")}</CardDescription>
      </CardHeader>
      <CardBody>
        <dl className="grid gap-gutter-lg sm:grid-cols-2">
          <Detail label={t("profile.name")} value={clinic.name} />
          <Detail label={t("profile.city")} value={clinic.city} />
          <Detail label={t("profile.address")} value={clinic.address} />
          <Detail label={t("profile.phone")} value={landline(clinic.primaryPhoneE164)} />
          <Detail label={t("profile.email")} value={clinic.email} />
          <Detail label={t("timezone")} value={clinic.timezone} />
        </dl>
      </CardBody>
    </Card>
  );
}

/** Reception and WhatsApp numbers and the reminder channel, read-only. */
export function ContactView({ clinic }: { clinic: ClinicResponse }) {
  const { t } = useTranslation("clinic");
  const { settings: s } = clinic;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("contact.title")}</CardTitle>
        <CardDescription>{t("viewOnlyNote")}</CardDescription>
      </CardHeader>
      <CardBody>
        <dl className="grid gap-gutter-lg sm:grid-cols-2">
          <Detail label={t("contact.receptionPhone")} value={landline(s.receptionPhoneE164)} />
          <Detail label={t("contact.whatsapp")} value={mobile(s.whatsappNumberE164)} />
          <div className="flex flex-col gap-gutter-xs sm:col-span-2">
            <dt className="text-label-sm text-on-surface-variant">{t("contact.locationLabel")}</dt>
            <dd className="text-body-md">
              {s.locationUrl ? (
                <a
                  className="text-primary hover:underline"
                  href={s.locationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("contact.locationOpen")}
                </a>
              ) : (
                t("notSet")
              )}
            </dd>
          </div>
          <Detail
            label={t("contact.channel")}
            value={t(`reminderChannels.${s.defaultReminderChannel}`)}
          />
        </dl>
      </CardBody>
    </Card>
  );
}

const DAYS = [1, 2, 3, 4, 5, 6, 7];

/** The weekly opening hours, read-only: one line per day, a split shift shows every block. */
export function WeeklyHoursView({ hours }: { hours: ClinicHoursResponse }) {
  const { t } = useTranslation(["clinic", "common"]);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("clinic:hours.weeklyTitle")}</CardTitle>
        <CardDescription>{t("clinic:viewOnlyNote")}</CardDescription>
      </CardHeader>
      <CardBody>
        <dl className="flex flex-col divide-y divide-outline-variant">
          {DAYS.map((weekday) => {
            const blocks = hours.weekly.filter((b) => b.weekday === weekday);
            const text = blocks
              .map((b) => `${formatTimeOfDay(b.opensAt)} – ${formatTimeOfDay(b.closesAt)}`)
              .join(", ");
            return (
              <div key={weekday} className="flex flex-wrap gap-gutter-lg py-gutter-sm">
                <dt className="w-40 font-label text-label-lg">{formatWeekday(weekday)}</dt>
                <dd className="tabular text-body-md">{text || t("common:week.closed")}</dd>
              </div>
            );
          })}
        </dl>
      </CardBody>
    </Card>
  );
}
