import { type ClinicHoursResponse, UpdateClinicHoursRequest } from "@oneswasth/shared";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { FormProblem } from "../../../components/FormProblem";
import { PageBody } from "../../../components/layout/PageBody";
import { SaveActions } from "../../../components/SaveActions";
import { Button } from "../../../components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import type { WeekBlock as WeekRow } from "../../../lib/timeline";
import { useUpdateHours } from "../api";
import { HoursEditor } from "./HoursEditor";

const rowsOf = (h: ClinicHoursResponse): WeekRow[] =>
  h.weekly.map((b) => ({ weekday: b.weekday, start: b.opensAt, end: b.closesAt }));
const weeklyOf = (rows: WeekRow[]) =>
  rows.map((r) => ({ weekday: r.weekday, opensAt: r.start, closesAt: r.end }));
const same = (a: WeekRow[], b: WeekRow[]) => JSON.stringify(a) === JSON.stringify(b);

/** The weekly operating hours (`PATCH /v1/clinic/hours`, the whole week replaces the old one). */
export function HoursCard({
  hours,
  onReload,
  bar,
  children,
}: {
  hours: ClinicHoursResponse;
  onReload: () => void;
  /** The page's command bar, given this week's save state and buttons. */
  bar: (actions: ReactNode) => ReactNode;
  /** What follows the weekly hours on the page (holidays). */
  children?: ReactNode;
}) {
  const { t } = useTranslation(["clinic", "common", "errors"]);
  const save = useUpdateHours();
  const saved = rowsOf(hours);
  const [draft, setDraft] = useState<{ base: WeekRow[]; rows: WeekRow[] }>({
    base: saved,
    rows: saved,
  });
  // The server's copy changed (a save, or a reload): start again from it.
  const current = same(draft.base, saved) ? draft : { base: saved, rows: saved };
  const body = { expectedVersion: hours.hoursVersion, weekly: weeklyOf(current.rows) };
  const parsed = UpdateClinicHoursRequest.safeParse(body);
  const [attempted, setAttempted] = useState(false);
  const issue = parsed.success
    ? undefined
    : parsed.error.issues.find((i) => i.path[0] === "weekly");
  const problem =
    attempted && issue ? { index: Number(issue.path[1] ?? 0), message: issue.message } : undefined;
  const dirty = !same(current.rows, saved);

  const copyMonday = () => {
    const monday = current.rows.filter((r) => r.weekday === 1);
    const kept = current.rows.filter((r) => r.weekday === 1 || r.weekday === 7);
    const copies = [2, 3, 4, 5, 6].flatMap((weekday) => monday.map((r) => ({ ...r, weekday })));
    const rows = [...kept, ...copies].sort((a, b) => a.weekday - b.weekday);
    save.reset();
    setDraft({ base: saved, rows });
  };

  return (
    <>
      {bar(
        <SaveActions
          dirty={dirty}
          saving={save.isPending}
          saved={save.isSuccess && !dirty}
          onDiscard={() => {
            save.reset();
            setAttempted(false);
            setDraft({ base: saved, rows: saved });
          }}
          onSave={() => {
            setAttempted(true);
            if (parsed.success) {
              save.mutate(parsed.data);
            }
          }}
        />,
      )}
      <PageBody>
        <FormProblem error={save.error} onReload={onReload} />
        <Card>
          <CardHeader
            actions={
              <Button size="sm" variant="secondary" leadingIcon="content_copy" onClick={copyMonday}>
                {t("clinic:hours.copyMonday")}
              </Button>
            }
          >
            <CardTitle>{t("clinic:hours.weeklyTitle")}</CardTitle>
            <CardDescription>{t("clinic:hours.weeklyHelp")}</CardDescription>
          </CardHeader>
          <HoursEditor
            rows={current.rows}
            problem={problem}
            onChange={(rows) => {
              save.reset();
              setDraft({ base: saved, rows });
            }}
          />
        </Card>
        {children}
      </PageBody>
    </>
  );
}
