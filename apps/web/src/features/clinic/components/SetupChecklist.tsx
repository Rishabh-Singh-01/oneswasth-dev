import type { ClinicResponse, SetupItem, SetupResponse } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { QueryState } from "../../../components/QueryState";
import { SupportDialog } from "../../../components/SupportDialog";
import { Alert } from "../../../components/ui/alert";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardDescription, CardHeader, CardRow, CardTitle } from "../../../components/ui/card";
import { Icon } from "../../../components/ui/icon";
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
  const steps = SETUP_STEPS.map(
    (s): Row => ({ key: s.item, path: s.path, done: isDone(s.item), optional: false }),
  );
  const contactDone = Boolean(
    clinic?.settings.whatsappNumberE164 ||
      clinic?.settings.locationUrl ||
      clinic?.settings.receptionPhoneE164,
  );
  const contact: Row = {
    key: "contact",
    path: "/setup/contact",
    done: contactDone,
    optional: true,
  };
  return [steps[0] as Row, contact, ...steps.slice(1)];
}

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
        icon="verified"
        title={
          <span className="flex flex-wrap items-center gap-gutter-sm">
            {t("setup.ready.title")}
            <Badge variant="neutral">{t("setup.ready.chip")}</Badge>
          </span>
        }
        action={
          <Button leadingIcon="support_agent" onClick={onSupport}>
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
      variant="progress"
      title={
        <span className="flex flex-wrap items-center gap-gutter-sm">
          {t("setup.banner.progress", { done, total, next: t(`setup.next.${next.item}`) })}
          <Badge variant="warning">{t("setup.inactive")}</Badge>
        </span>
      }
      action={
        <Button asChild trailingIcon="arrow_forward">
          <Link to={next.path ?? "/setup"}>{t("setup.continue")}</Link>
        </Button>
      }
    >
      <span className="text-body-sm text-on-surface-variant">{t("setup.summaryNote")}</span>
    </Alert>
  );
}

function Progress({ done, total }: { done: number; total: number }) {
  const { t } = useTranslation("clinic");
  return (
    <div className="flex items-center gap-gutter-sm">
      <div
        role="progressbar"
        aria-label={t("setup.progressLabel")}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        className="h-2 w-32 overflow-hidden rounded-full bg-surface-container"
      >
        <div
          className="h-full rounded-full bg-primary transition-all duration-surface-enter"
          style={{ width: `${total ? (done / total) * 100 : 0}%` }}
        />
      </div>
      <span className="font-mono text-mono-sm tabular text-on-surface-variant">
        {`${done} / ${total}`}
      </span>
    </div>
  );
}

function ChecklistRow({
  row,
  index,
  clinic,
  isNext,
}: {
  row: Row;
  index: number;
  clinic: ClinicResponse | undefined;
  isNext: boolean;
}) {
  const { t } = useTranslation("clinic");
  const text = row.done
    ? t(`setup.doneHelp.${row.key}`, { name: clinic?.name, city: clinic?.city ?? "" })
    : t(`setup.todoHelp.${row.key}`);
  return (
    <CardRow className="items-start sm:items-center">
      <div className="flex items-start gap-gutter-md">
        <Icon
          name={row.done ? "check_circle" : "radio_button_unchecked"}
          size="xl"
          className={row.done ? "mt-0.5 text-success" : "mt-0.5 text-on-surface-variant"}
        />
        <div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <p className="font-title text-title-md">{`${index + 1}. ${t(`setup.items.${row.key}`)}`}</p>
            {row.optional ? <Badge variant="neutral">{t("setup.optional")}</Badge> : null}
            {row.done ? (
              <Badge variant="success">{t("setup.done")}</Badge>
            ) : (
              <Badge variant="warning">{t("setup.todo")}</Badge>
            )}
          </div>
          <p className="mt-gutter-xs text-body-sm text-on-surface-variant">{text}</p>
        </div>
      </div>
      {row.path ? (
        <Button
          asChild
          variant={isNext ? "primary" : "secondary"}
          trailingIcon="chevron_right"
          className="shrink-0"
        >
          <Link to={row.path}>{t("setup.open")}</Link>
        </Button>
      ) : null}
    </CardRow>
  );
}

/** The activation checklist with its banner, progress meter and the support dialog. */
export function SetupChecklist() {
  const { t } = useTranslation("clinic");
  const query = useSetup();
  const clinic = useClinic().data;
  const [supportOpen, setSupportOpen] = useState(false);
  return (
    <QueryState query={query}>
      {(setup) => {
        const { done, total, next } = progressOf(setup);
        const rows = rowsOf(setup, clinic);
        return (
          <>
            <SummaryBanner setup={setup} onSupport={() => setSupportOpen(true)} />
            <Card>
              <CardHeader actions={<Progress done={done} total={total} />}>
                <CardTitle>{t("setup.checklistTitle")}</CardTitle>
                <CardDescription>{t("setup.checklistHelp", { count: total })}</CardDescription>
              </CardHeader>
              {rows.map((row, i) => (
                <ChecklistRow
                  key={row.key}
                  row={row}
                  index={i}
                  clinic={clinic}
                  isNext={row.key === next?.item}
                />
              ))}
              <div className="flex flex-wrap items-center justify-between gap-gutter-md border-t border-outline-variant bg-surface-container-low px-gutter-xl py-gutter-lg">
                <p className="flex items-center gap-gutter-sm text-body-sm text-on-surface-variant">
                  <Icon name="info" size="md" />
                  {t("setup.permissionNote")}
                </p>
                <Button variant="ghost" onClick={() => setSupportOpen(true)}>
                  {t("setup.needHelp")}
                </Button>
              </div>
            </Card>
            <SupportDialog
              open={supportOpen}
              onOpenChange={setSupportOpen}
              title={t("setup.support.title")}
              subtitle={t("setup.support.subtitle")}
              doneLabel={t("setup.support.done")}
            >
              {t("setup.support.body", { clinic: clinic?.name ?? "" })}
            </SupportDialog>
          </>
        );
      }}
    </QueryState>
  );
}
