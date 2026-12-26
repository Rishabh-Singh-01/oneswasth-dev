import { useState } from "react";
import { useTranslation } from "react-i18next";
import { EditFormLayout } from "../../../components/EditFormLayout";
import { SettingsPanel, SettingsRow } from "../../../components/layout/SettingsPanel";
import { StatStrip } from "../../../components/StatStrip";
import { ScheduleTimeline } from "../../../components/schedule/ScheduleTimeline";
import { Field } from "../../../components/ui/field";
import { Switch } from "../../../components/ui/switch";
import type { WeekBlock } from "../../../lib/timeline";
import { Sample, Section } from "./Section";

const HOURS = [1, 2, 3, 4, 5].map((weekday) => ({ weekday, opensAt: "09:00", closesAt: "18:00" }));
const BLOCKS: WeekBlock[] = [
  { weekday: 1, start: "10:00", end: "13:00" },
  { weekday: 1, start: "17:00", end: "19:00" },
  { weekday: 6, start: "10:00", end: "14:00" },
];

export function WorkspaceSection() {
  const { t } = useTranslation("dev");
  const [rows, setRows] = useState(BLOCKS);
  const [openDay, setOpenDay] = useState<number | null>(null);
  return (
    <Section id="workspace" title={t("workspace.title")}>
      <Sample label={t("workspace.stats")}>
        <StatStrip
          label={t("workspace.stats")}
          stats={[
            { label: t("workspace.doctors"), value: 2 },
            { label: t("workspace.room"), value: 1, tone: "error" },
          ]}
          progress={{ label: t("workspace.steps"), done: 4, total: 5 }}
        />
      </Sample>
      <Sample label={t("workspace.facts")}>
        <StatStrip
          label={t("workspace.facts")}
          stats={[
            { label: t("workspace.room"), value: t("workspace.detailsTitle") },
            { label: t("workspace.doctors"), value: t("misc.person") },
          ]}
        />
      </Sample>
      <Sample label={t("workspace.settings")}>
        <SettingsPanel>
          <SettingsRow title={t("workspace.detailsTitle")} help={t("workspace.detailsHelp")}>
            <Field label={t("workspace.room")} />
            <div className="flex items-end gap-gutter-sm pb-gutter-sm">
              <Switch aria-label={t("workspace.open")} defaultChecked />
              <span className="text-body-sm">{t("workspace.open")}</span>
            </div>
          </SettingsRow>
        </SettingsPanel>
      </Sample>
      <Sample label={t("workspace.editForm")}>
        <EditFormLayout
          id="catalog-edit-form"
          edit={{
            submit: (e) => e.preventDefault(),
            saveState: { dirty: true, saving: false, saved: false, onDiscard: () => undefined },
            error: null,
          }}
          onReload={() => undefined}
          bar={(actions) => <div className="flex items-center gap-gutter-sm">{actions}</div>}
        >
          <SettingsPanel>
            <SettingsRow title={t("workspace.detailsTitle")}>
              <Field label={t("workspace.doctors")} />
            </SettingsRow>
          </SettingsPanel>
        </EditFormLayout>
      </Sample>
      <Sample label={t("workspace.timeline")}>
        <div className="overflow-hidden rounded-xl border border-panel-border bg-surface-container-lowest">
          <ScheduleTimeline
            rows={rows}
            hours={HOURS}
            onChange={setRows}
            openDay={openDay}
            onOpenDay={setOpenDay}
          />
        </div>
      </Sample>
    </Section>
  );
}
