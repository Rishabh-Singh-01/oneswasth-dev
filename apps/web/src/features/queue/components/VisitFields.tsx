import { type QueueBoard, REASON_MAX } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Field } from "../../../components/ui/field";
import { SegmentedControl } from "../../../components/ui/segmented-control";
import type { VisitDraft, VisitMode } from "../visit-draft";
import { DoctorSelect } from "./DoctorSelect";

/** What happens today, which doctor, and why. Shared by the dialog and the registration form. */
export function VisitFields({
  board,
  draft,
  modes,
  onChange,
  tried,
}: {
  board: QueueBoard;
  draft: VisitDraft;
  modes: readonly VisitMode[];
  onChange: (change: Partial<VisitDraft>) => void;
  /** Someone tried to save: say what is missing. */
  tried: boolean;
}) {
  const { t } = useTranslation(["queue", "common"]);
  const { mode, doctorId } = draft;
  const missing = tried && mode === "queue" && !doctorId;
  return (
    <>
      {modes.length > 1 ? (
        <div className="flex flex-col gap-1.5 md:col-span-2">
          <SegmentedControl
            className="self-start"
            label={t("queue:add.modeLabel")}
            options={modes.map((m) => ({ value: m, label: t(`queue:add.mode.${m}`) }))}
            value={mode}
            onValueChange={(next) => onChange({ mode: next })}
          />
          <p className="text-label-sm font-normal text-on-surface-variant">
            {t(`queue:add.modeHelp.${mode}`)}
          </p>
        </div>
      ) : null}
      {mode === "none" ? null : (
        <>
          <DoctorSelect
            label={t("queue:add.doctor")}
            doctors={board.doctors}
            value={doctorId}
            onChange={(id) => onChange({ doctorId: id })}
            optional={mode === "arrived"}
            error={missing ? t("queue:add.doctorRequired") : undefined}
          />
          <Field
            label={t("queue:add.reason")}
            optionalLabel={t("common:optional")}
            placeholder={t("queue:add.reasonPlaceholder")}
            autoComplete="off"
            maxLength={REASON_MAX}
            value={draft.reason}
            onChange={(e) => onChange({ reason: e.target.value })}
          />
        </>
      )}
    </>
  );
}
