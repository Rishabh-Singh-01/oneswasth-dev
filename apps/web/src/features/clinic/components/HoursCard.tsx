import { type ClinicHoursResponse, UpdateClinicHoursRequest } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FormProblem } from "../../../components/FormProblem";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import {
  Card,
  CardBody,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../../../components/ui/card";
import { WeekEditor, type WeekRow } from "../../../components/WeekEditor";
import { useUpdateHours } from "../api";

const rowsOf = (h: ClinicHoursResponse): WeekRow[] =>
  h.weekly.map((b) => ({ weekday: b.weekday, start: b.opensAt, end: b.closesAt }));
const weeklyOf = (rows: WeekRow[]) =>
  rows.map((r) => ({ weekday: r.weekday, opensAt: r.start, closesAt: r.end }));
const same = (a: WeekRow[], b: WeekRow[]) => JSON.stringify(a) === JSON.stringify(b);

/** The weekly operating hours (`PATCH /v1/clinic/hours`, the whole week replaces the old one). */
export function HoursCard({
  hours,
  onReload,
}: {
  hours: ClinicHoursResponse;
  onReload: () => void;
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

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("clinic:hours.weeklyTitle")}</CardTitle>
        <CardDescription>{t("clinic:hours.weeklyHelp")}</CardDescription>
      </CardHeader>
      <CardBody className="flex flex-col gap-gutter-lg">
        <FormProblem error={save.error} onReload={onReload} />
        <WeekEditor
          kind="hours"
          rows={current.rows}
          problem={problem}
          onChange={(rows) => {
            save.reset();
            setDraft({ base: saved, rows });
          }}
        />
      </CardBody>
      <CardFooter>
        {save.isSuccess && !dirty ? (
          <Alert variant="success" className="mr-auto">
            {t("common:saved")}
          </Alert>
        ) : null}
        <Button
          loading={save.isPending}
          disabled={!dirty}
          onClick={() => {
            setAttempted(true);
            if (parsed.success) {
              save.mutate(parsed.data);
            }
          }}
        >
          {save.isPending ? t("common:saving") : t("common:save")}
        </Button>
      </CardFooter>
    </Card>
  );
}
