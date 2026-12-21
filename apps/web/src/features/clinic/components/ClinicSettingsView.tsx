import type {
  ClinicHoursResponse,
  ClinicResponse,
  IndianPhoneE164,
  MobileE164,
} from "@oneswasth/shared";
import { formatIndianMobile, formatIndianPhone } from "@oneswasth/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { Badge } from "../../../components/ui/badge";
import { Card, CardBody, CardHeader, CardRow, CardTitle } from "../../../components/ui/card";
import { Icon } from "../../../components/ui/icon";
import { formatClinicDateWithDay, formatTimeOfDay, formatWeekday } from "../../../lib/format";
import { cn } from "../../../lib/utils";
import { useDateExceptions } from "../api";

function Detail({
  label,
  mono = false,
  className,
  children,
}: {
  label: string;
  mono?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <dt className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
        {label}
      </dt>
      <dd className={cn("mt-gutter-xs", mono ? "font-mono text-mono-sm tabular" : "text-body-md")}>
        {children}
      </dd>
    </div>
  );
}

/** A value, or "Not set" in italics. */
function Value({ value }: { value: string | undefined }) {
  const { t } = useTranslation("clinic");
  return value ? value : <span className="text-on-surface-variant italic">{t("notSet")}</span>;
}

const landline = (v: string | undefined) =>
  v ? formatIndianPhone(v as IndianPhoneE164) : undefined;
const mobile = (v: string | undefined) => (v ? formatIndianMobile(v as MobileE164) : undefined);

function DetailsCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardBody>
        <h2 className="mb-gutter-lg font-headline text-headline-md">{title}</h2>
        <dl className="grid gap-gutter-lg sm:grid-cols-2">{children}</dl>
      </CardBody>
    </Card>
  );
}

/** The clinic's profile, read-only (for doctors and receptionists). */
export function ClinicProfileView({ clinic }: { clinic: ClinicResponse }) {
  const { t } = useTranslation("clinic");
  return (
    <DetailsCard title={t("profile.title")}>
      <Detail label={t("profile.name")}>
        <Value value={clinic.name} />
      </Detail>
      <Detail label={t("profile.city")}>
        <Value value={clinic.city} />
      </Detail>
      <Detail label={t("profile.address")} className="sm:col-span-2">
        <Value value={clinic.address} />
      </Detail>
      <Detail label={t("profile.phone")} mono>
        <Value value={landline(clinic.primaryPhoneE164)} />
      </Detail>
      <Detail label={t("profile.email")}>
        <Value value={clinic.email} />
      </Detail>
    </DetailsCard>
  );
}

/** Reception and WhatsApp numbers, the reminder channel and the map link, read-only. */
export function ContactView({ clinic }: { clinic: ClinicResponse }) {
  const { t } = useTranslation("clinic");
  const { settings: s } = clinic;
  return (
    <DetailsCard title={t("contact.title")}>
      <Detail label={t("contact.receptionPhone")} mono>
        <Value value={landline(s.receptionPhoneE164)} />
      </Detail>
      <Detail label={t("contact.whatsapp")} mono>
        <Value value={mobile(s.whatsappNumberE164)} />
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

const DAYS = [1, 2, 3, 4, 5, 6, 7];

/** Consecutive days with the same hours become one line (`Mon – Fri`). */
function groupDays(hours: ClinicHoursResponse) {
  const lines = DAYS.map((weekday) => ({
    weekday,
    text: hours.weekly
      .filter((b) => b.weekday === weekday)
      .map((b) => `${formatTimeOfDay(b.opensAt)} – ${formatTimeOfDay(b.closesAt)}`)
      .join(", "),
  }));
  const groups: { first: number; last: number; text: string }[] = [];
  for (const line of lines) {
    const prev = groups.at(-1);
    if (prev && prev.text === line.text && prev.last === line.weekday - 1) {
      prev.last = line.weekday;
    } else {
      groups.push({ first: line.weekday, last: line.weekday, text: line.text });
    }
  }
  return groups;
}

/** The weekly opening hours, read-only: one line per run of days with the same hours. */
export function WeeklyHoursView({ hours }: { hours: ClinicHoursResponse }) {
  const { t } = useTranslation(["clinic", "common"]);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("clinic:hours.weeklyTitle")}</CardTitle>
      </CardHeader>
      <dl>
        {groupDays(hours).map((g) => {
          const label =
            g.first === g.last
              ? formatWeekday(g.first)
              : `${formatWeekday(g.first, "short")} – ${formatWeekday(g.last, "short")}`;
          return (
            <CardRow key={g.first} className={cn(!g.text && "bg-surface-container-low/40")}>
              <dt className="font-title text-title-md">{label}</dt>
              <dd
                className={
                  g.text
                    ? "font-mono text-mono-sm tabular"
                    : "font-label text-label-sm text-on-surface-variant"
                }
              >
                {g.text || t("common:week.closed")}
              </dd>
            </CardRow>
          );
        })}
      </dl>
    </Card>
  );
}

/** Upcoming holidays and special days, read-only. */
export function HolidaysView({ timezone }: { timezone: string }) {
  const { t } = useTranslation("clinic");
  const query = useDateExceptions();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("holidays.upcomingTitle")}</CardTitle>
      </CardHeader>
      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={{ icon: "event_available", title: t("holidays.emptyTitle") }}
      >
        {(page) => (
          <ul>
            {page.items.map((d) => (
              <li key={d.id}>
                <CardRow>
                  <span className="font-mono text-mono-sm tabular">
                    {[formatClinicDateWithDay(d.date, timezone), d.note]
                      .filter(Boolean)
                      .join(" — ")}
                  </span>
                  <Badge variant={d.kind === "closed" ? "error" : "info"}>
                    {t(`dateExceptionKinds.${d.kind}`)}
                  </Badge>
                </CardRow>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
    </Card>
  );
}
