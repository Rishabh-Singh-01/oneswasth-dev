import { DATE_EXCEPTION_NOTE_MAX, newId } from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { z } from "zod";
import { DialogForm } from "../DialogForm";
import { validationKey } from "../field-error";
import { TimeSelect } from "../TimeSelect";
import { Field } from "../ui/field";
import { RadioCard, RadioCardGroup } from "../ui/radio-card";

export type SpecialDayDraft = {
  date: string;
  /** Other hours, instead of the whole day off. */
  hasHours: boolean;
  from: string;
  to: string;
  /** Without spaces around it; empty when there is none. */
  note: string;
};
const EMPTY: SpecialDayDraft = {
  date: "",
  hasHours: false,
  from: "09:00",
  to: "13:00",
  note: "",
};

type SpecialDayTexts = {
  date: string;
  kind: string;
  dayOff: string;
  otherHours: string;
  hours: string;
  from: string;
  to: string;
  note: string;
  notePlaceholder: string;
  submit: string;
};

type FieldsProps = {
  draft: SpecialDayDraft;
  texts: SpecialDayTexts;
  set: (patch: Partial<SpecialDayDraft>) => void;
  dateError: string | undefined;
  hoursError: string | undefined;
};

function Fields({ draft, texts, set, dateError, hoursError }: FieldsProps) {
  const { t } = useTranslation("common");
  return (
    <>
      <Field
        label={texts.date}
        type="date"
        tabular
        required
        value={draft.date}
        error={dateError}
        onChange={(e) => set({ date: e.target.value })}
      />
      <RadioCardGroup legend={`${texts.kind} *`}>
        {[false, true].map((hasHours) => (
          <RadioCard
            key={String(hasHours)}
            name="special-day-kind"
            value={hasHours ? "hours" : "off"}
            title={hasHours ? texts.otherHours : texts.dayOff}
            checked={draft.hasHours === hasHours}
            onChange={() => set({ hasHours })}
          />
        ))}
      </RadioCardGroup>
      {draft.hasHours ? (
        <div className="flex flex-col gap-gutter-xs rounded-lg border border-outline-variant bg-surface-container-low p-gutter-md">
          <p className="font-label text-label-sm">{texts.hours}</p>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <TimeSelect value={draft.from} label={texts.from} onChange={(from) => set({ from })} />
            <span className="text-body-sm text-on-surface-variant">{t("week.to")}</span>
            <TimeSelect value={draft.to} label={texts.to} onChange={(to) => set({ to })} />
          </div>
          {hoursError ? (
            <p role="alert" className="text-body-sm text-error">
              {hoursError}
            </p>
          ) : null}
        </div>
      ) : null}
      <Field
        label={texts.note}
        optionalLabel={t("optional")}
        maxLength={DATE_EXCEPTION_NOTE_MAX}
        placeholder={texts.notePlaceholder}
        value={draft.note}
        onChange={(e) => set({ note: e.target.value })}
      />
    </>
  );
}

/**
 * Adds one special day, checked with the shared request schema. Mount it only while its dialog is
 * open: every opening starts with a fresh form and a fresh id, so a retry does not add it twice.
 */
export function SpecialDayForm<S extends z.ZodType>({
  schema,
  toRequest,
  add,
  texts,
  onDone,
}: {
  schema: S;
  toRequest: (id: string, draft: SpecialDayDraft) => unknown;
  /** The mutation that adds it. */
  add: {
    mutate: (body: z.output<S>, options: { onSuccess: () => void }) => void;
    isPending: boolean;
    error: unknown;
  };
  texts: SpecialDayTexts;
  onDone: () => void;
}) {
  const { t } = useTranslation(["clinic", "common"]);
  const [id] = useState(newId);
  const [draft, setDraft] = useState(EMPTY);
  const [tried, setTried] = useState(false);
  const parsed = schema.safeParse(toRequest(id, { ...draft, note: draft.note.trim() }));
  const issues = tried && !parsed.success ? parsed.error.issues : [];
  // The last one: a shape problem comes first, then the rule it broke, which has a text.
  const about = (isDate: boolean) =>
    issues.findLast((i) => (i.path[0] === "date") === isDate)?.message;
  const errorOf = (message: string | undefined) =>
    message === undefined ? undefined : t(validationKey(message));
  return (
    <DialogForm
      action={add}
      onSubmit={() => {
        setTried(true);
        if (parsed.success) {
          add.mutate(parsed.data, { onSuccess: onDone });
        }
      }}
      onCancel={onDone}
      submitLabel={texts.submit}
    >
      <Fields
        draft={draft}
        texts={texts}
        set={(patch) => setDraft((d) => ({ ...d, ...patch }))}
        dateError={errorOf(about(true))}
        hoursError={errorOf(about(false))}
      />
    </DialogForm>
  );
}
