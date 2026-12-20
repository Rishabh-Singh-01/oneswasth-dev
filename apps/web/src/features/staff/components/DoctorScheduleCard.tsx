import {
  type ClinicHoursBlock,
  type DoctorDetail,
  isOutsideClinicHours,
  UpdateDoctorScheduleRequest,
} from "@oneswasth/shared";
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
import { useUpdateSchedule } from "../api";

const rowsOf = (d: DoctorDetail): WeekRow[] =>
  d.blocks.map((b) => ({ weekday: b.weekday, start: b.startsAt, end: b.endsAt }));
const blocksOf = (rows: WeekRow[]) =>
  rows.map((r) => ({ weekday: r.weekday, startsAt: r.start, endsAt: r.end }));
const same = (a: WeekRow[], b: WeekRow[]) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The doctor's weekly schedule (`PATCH /v1/doctors/:id/schedule`, the whole week replaces the old
 * one). Blocks outside the clinic's hours get a warning, not an error (the owner may mean it).
 */
export function DoctorScheduleCard({
  doctor,
  clinicHours,
  onReload,
}: {
  doctor: DoctorDetail;
  clinicHours: readonly ClinicHoursBlock[];
  onReload: () => void;
}) {
  const { t } = useTranslation(["staff", "common", "errors", "clinic"]);
  const save = useUpdateSchedule(doctor.id);
  const saved = rowsOf(doctor);
  const [draft, setDraft] = useState({ base: saved, rows: saved });
  const current = same(draft.base, saved) ? draft : { base: saved, rows: saved };
  const parsed = UpdateDoctorScheduleRequest.safeParse({
    expectedVersion: doctor.version,
    blocks: blocksOf(current.rows),
  });
  const [tried, setTried] = useState(false);
  const issue = parsed.success
    ? undefined
    : parsed.error.issues.find((i) => i.path[0] === "blocks");
  const problem =
    tried && issue ? { index: Number(issue.path[1] ?? 0), message: issue.message } : undefined;
  const outside = (r: WeekRow) =>
    isOutsideClinicHours({ weekday: r.weekday, startsAt: r.start, endsAt: r.end }, clinicHours);
  const dirty = !same(current.rows, saved);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("staff:doctor.scheduleTitle")}</CardTitle>
        <CardDescription>{t("staff:doctor.scheduleHelp")}</CardDescription>
      </CardHeader>
      <CardBody className="flex flex-col gap-gutter-lg">
        <FormProblem error={save.error} onReload={onReload} />
        {current.rows.some(outside) ? (
          <Alert variant="warning">{t("staff:doctor.outsideNote")}</Alert>
        ) : null}
        <WeekEditor
          kind="schedule"
          rows={current.rows}
          problem={problem}
          isOutside={outside}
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
            setTried(true);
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
