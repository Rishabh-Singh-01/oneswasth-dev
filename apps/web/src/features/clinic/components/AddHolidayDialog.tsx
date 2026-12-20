import { CreateDateExceptionRequest, DateExceptionKind, newId } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { validationKey } from "../../../components/field-error";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "../../../components/ui/dialog";
import { Field, FieldShell } from "../../../components/ui/field";
import { Select } from "../../../components/ui/select";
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
  const { t } = useTranslation("clinic");
  return (
    <>
      <Field
        label={t("holidays.date")}
        type="date"
        required
        value={draft.date}
        error={err("date")}
        onChange={(e) => set({ date: e.target.value })}
      />
      <FieldShell label={t("holidays.kind")}>
        {(a11y) => (
          <Select
            {...a11y}
            value={draft.kind}
            onChange={(e) => set({ kind: DateExceptionKind.parse(e.target.value) })}
          >
            {DateExceptionKind.options.map((k) => (
              <option key={k} value={k}>
                {t(`dateExceptionKinds.${k}`)}
              </option>
            ))}
          </Select>
        )}
      </FieldShell>
      {draft.kind === "modified_hours" ? (
        <div className="grid grid-cols-2 gap-gutter-md">
          <Field
            label={t("holidays.opens")}
            type="time"
            step={300}
            value={draft.opensAt}
            error={err("opensAt")}
            onChange={(e) => set({ opensAt: e.target.value })}
          />
          <Field
            label={t("holidays.closes")}
            type="time"
            step={300}
            value={draft.closesAt}
            error={err("closesAt")}
            onChange={(e) => set({ closesAt: e.target.value })}
          />
        </div>
      ) : null}
      <Field
        label={t("holidays.note")}
        maxLength={200}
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
        <Button type="submit" disabled={add.isPending}>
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
        <DialogHeader title={t("clinic:holidays.addTitle")} closeLabel={t("common:close")} />
        {/* Mounted only while open, so every opening starts with a fresh form and a fresh id. */}
        {open ? <AddHolidayForm onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}
