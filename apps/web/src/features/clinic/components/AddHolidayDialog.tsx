import {
  CreateDateExceptionRequest,
  DATE_EXCEPTION_NOTE_MAX,
  DateExceptionKind,
  newId,
} from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { validationKey } from "../../../components/field-error";
import { TimeSelect } from "../../../components/TimeSelect";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "../../../components/ui/dialog";
import { Field } from "../../../components/ui/field";
import { RadioCard, RadioCardGroup } from "../../../components/ui/radio-card";
import { errorKey } from "../../../lib/api/client";
import { useAddDateException } from "../api";

type Draft = {
  date: string;
  kind: DateExceptionKind;
  opensAt: string;
  closesAt: string;
  note: string;
};
const EMPTY: Draft = { date: "", kind: "closed", opensAt: "09:00", closesAt: "13:00", note: "" };

/** The request for a draft: a closed day carries no times, an empty note is left out. */
const requestOf = (id: string, d: Draft) => ({
  id,
  date: d.date,
  kind: d.kind,
  ...(d.kind === "modified_hours" ? { opensAt: d.opensAt, closesAt: d.closesAt } : {}),
  ...(d.note.trim() ? { note: d.note.trim() } : {}),
});

type FieldsProps = {
  draft: Draft;
  set: (patch: Partial<Draft>) => void;
  err: (field: string) => string | undefined;
};

function HolidayFields({ draft, set, err }: FieldsProps) {
  const { t } = useTranslation(["clinic", "common"]);
  return (
    <>
      <Field
        label={t("holidays.date")}
        type="date"
        tabular
        required
        value={draft.date}
        error={err("date")}
        onChange={(e) => set({ date: e.target.value })}
      />
      <RadioCardGroup legend={`${t("holidays.kind")} *`}>
        {DateExceptionKind.options.map((k) => (
          <RadioCard
            key={k}
            name="holiday-kind"
            value={k}
            title={t(`dateExceptionKinds.${k}`)}
            checked={draft.kind === k}
            onChange={() => set({ kind: k })}
          />
        ))}
      </RadioCardGroup>
      {draft.kind === "modified_hours" ? (
        <div className="flex flex-col gap-gutter-xs rounded-lg border border-outline-variant bg-surface-container-low p-gutter-md">
          <p className="font-label text-label-sm">{t("holidays.specialHours")}</p>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <TimeSelect
              value={draft.opensAt}
              label={t("holidays.opens")}
              onChange={(v) => set({ opensAt: v })}
            />
            <span className="text-body-sm text-on-surface-variant">{t("common:week.to")}</span>
            <TimeSelect
              value={draft.closesAt}
              label={t("holidays.closes")}
              onChange={(v) => set({ closesAt: v })}
            />
          </div>
          {err("opensAt") || err("closesAt") ? (
            <p role="alert" className="text-body-sm text-error">
              {err("closesAt") ?? err("opensAt")}
            </p>
          ) : null}
        </div>
      ) : null}
      <Field
        label={t("holidays.reason")}
        optionalLabel={t("common:optional")}
        maxLength={DATE_EXCEPTION_NOTE_MAX}
        placeholder={t("holidays.reasonPlaceholder")}
        value={draft.note}
        onChange={(e) => set({ note: e.target.value })}
      />
    </>
  );
}

function AddHolidayForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation(["clinic", "common", "errors"]);
  // One id per opening of the dialog, so a retry after a lost response does not add the day twice.
  const [id] = useState(newId);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [tried, setTried] = useState(false);
  const add = useAddDateException();
  const parsed = CreateDateExceptionRequest.safeParse(requestOf(id, draft));
  const issues = new Map<string, string>();
  if (!parsed.success) {
    for (const i of parsed.error.issues) {
      issues.set(String(i.path[0]), i.message);
    }
  }
  const err = (field: string) =>
    tried && issues.has(field) ? t(validationKey(issues.get(field))) : undefined;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (parsed.success) {
          add.mutate(parsed.data, { onSuccess: onDone });
        }
      }}
    >
      <DialogBody className="flex flex-col gap-gutter-lg">
        {add.error ? <Alert variant="error">{t(errorKey(add.error))}</Alert> : null}
        <HolidayFields draft={draft} set={(patch) => setDraft({ ...draft, ...patch })} err={err} />
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onDone}>
          {t("common:cancel")}
        </Button>
        <Button type="submit" loading={add.isPending}>
          {t("clinic:holidays.submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function AddHolidayDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["clinic", "common"]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader
          title={t("clinic:holidays.addTitle")}
          description={t("clinic:holidays.addHelp")}
          closeLabel={t("common:close")}
        />
        {/* Mounted only while open, so every opening starts with a fresh form and a fresh id. */}
        {open ? <AddHolidayForm onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}
