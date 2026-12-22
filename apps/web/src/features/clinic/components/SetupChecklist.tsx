import type { ClinicResponse, SetupItem, SetupResponse } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { QueryState } from "../../../components/QueryState";
import { Alert } from "../../../components/ui/alert";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { Icon } from "../../../components/ui/icon";
import { cn } from "../../../lib/utils";
import { useClinic, useSetup } from "../api";
import { progressOf, SETUP_STEPS } from "../setup-progress";

type Row = {
  key: SetupItem | "contact";
  path: string | undefined;
  done: boolean;
  optional: boolean;
};

/** The checklist rows in the order of the design. Contact is shown but never blocks activation. */
function rowsOf(setup: SetupResponse, clinic: ClinicResponse | undefined): Row[] {
  const { isDone } = progressOf(setup);
  const step = (item: SetupItem): Row => ({
    key: item,
    path: SETUP_STEPS.find((s) => s.item === item)?.path,
    done: isDone(item),
    optional: false,
  });
  const contactDone = Boolean(
    clinic?.settings.whatsappNumberE164 ||
      clinic?.settings.locationUrl ||
      clinic?.settings.receptionPhoneE164,
  );
  return [
    step("clinic_profile"),
    step("owner_account"),
    step("clinic_hours"),
    step("doctor"),
    step("receptionist"),
    { key: "contact", path: "/setup/contact", done: contactDone, optional: true },
  ];
}

/** What is next while steps remain, or that the clinic is ready. Nothing once it is active. */
function SummaryBanner({ setup, onSupport }: { setup: SetupResponse; onSupport: () => void }) {
  const { t } = useTranslation("clinic");
  const { done, total, next } = progressOf(setup);
  if (setup.status === "active") {
    return null;
  }
  if (setup.isComplete || !next) {
    return (
      <Alert
        variant="success"
        icon="rocket_launch"
        title={t("setup.ready.title")}
        action={
          <Button size="sm" leadingIcon="support_agent" onClick={onSupport}>
            {t("setup.contactSupport")}
          </Button>
        }
      >
        <span className="text-body-sm">{t("setup.ready.body")}</span>
      </Alert>
    );
  }
  return (
    <Alert
      variant="info"
      icon="pending_actions"
      title={t("setup.banner.progress", { done, total, next: t(`setup.next.${next.item}`) })}
      action={
        <Button asChild size="sm" trailingIcon="arrow_forward">
          <Link to={next.path ?? "/setup"}>{t("setup.continue")}</Link>
        </Button>
      }
    >
      <span className="text-body-sm">{t("setup.summaryNote")}</span>
    </Alert>
  );
}

function ChecklistRow({ row, clinic }: { row: Row; clinic: ClinicResponse | undefined }) {
  const { t } = useTranslation("clinic");
  const text = row.done
    ? t(`setup.doneHelp.${row.key}`, { name: clinic?.name, city: clinic?.city ?? "" })
    : t(`setup.todoHelp.${row.key}`);
  return (
    <li className="flex items-center gap-gutter-lg border-b border-outline-variant px-gutter-xl py-3.5">
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-full",
          row.done
            ? "bg-success-container text-success"
            : "border border-outline-variant text-on-surface-variant",
        )}
      >
        <Icon name={row.done ? "check" : "more_horiz"} size="md" />
        <span className="sr-only">{t(row.done ? "setup.done" : "setup.todo")}</span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-gutter-sm font-title text-title-sm">
          {t(`setup.items.${row.key}`)}
          {row.optional ? <Badge variant="neutral">{t("setup.optional")}</Badge> : null}
        </p>
        <p className="text-body-sm text-on-surface-variant">{text}</p>
      </div>
      {row.path ? (
        <Button asChild variant="link" className="shrink-0">
          <Link to={row.path}>{t("setup.open")}</Link>
        </Button>
      ) : null}
    </li>
  );
}

/** The activation checklist with its banner. */
export function SetupChecklist({
  onSupport,
  children,
}: {
  onSupport: () => void;
  /** Sits between the banner and the checklist (the page's stat strip). */
  children?: React.ReactNode;
}) {
  const { t } = useTranslation("clinic");
  const query = useSetup();
  const clinic = useClinic().data;
  return (
    <QueryState query={query}>
      {(setup) => (
        <>
          <SummaryBanner setup={setup} onSupport={onSupport} />
          {children}
          <Card>
            <CardHeader>
              <CardTitle>{t("setup.checklistTitle")}</CardTitle>
              <CardDescription>{t("setup.checklistHelp")}</CardDescription>
            </CardHeader>
            <ul>
              {rowsOf(setup, clinic).map((row) => (
                <ChecklistRow key={row.key} row={row} clinic={clinic} />
              ))}
            </ul>
            <p className="flex items-center gap-gutter-sm bg-surface-container-low px-gutter-xl py-gutter-md text-body-sm text-on-surface-variant">
              <Icon name="verified_user" size="md" />
              {t("setup.permissionNote")}
            </p>
          </Card>
        </>
      )}
    </QueryState>
  );
}
