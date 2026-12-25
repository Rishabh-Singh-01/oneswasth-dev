import { CONSULTATION_NOTE_MAX } from "@oneswasth/shared";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { FieldShell } from "../../../components/ui/field";
import { Textarea } from "../../../components/ui/textarea";
import { errorKey } from "../../../lib/api/client";
import type { NoteDraft } from "../use-note-draft";

type NoteEditorProps = {
  draft: NoteDraft;
  /** The original (`note`) or a later entry. */
  kind: "note" | "amendment";
  /** The visit no longer takes notes from this doctor: the text stays, to be copied. */
  closed: boolean;
  /** Puts the cursor in the box when it appears. */
  focus: boolean;
  onChange: (text: string) => void;
  onSave: () => void;
  /** Closes the box and drops the text. Without it there is no Cancel. */
  onCancel?: (() => void) | undefined;
};

const TEXT = {
  note: {
    label: "visits:notes.noteLabel",
    placeholder: "visits:notes.notePlaceholder",
    help: "visits:notes.noteHelp",
    save: "visits:notes.saveNote",
  },
  amendment: {
    label: "visits:notes.amendment",
    placeholder: "visits:notes.amendmentPlaceholder",
    help: "visits:notes.amendmentHelp",
    save: "visits:notes.saveAmendment",
  },
} as const;

/** The box a doctor writes a note in. */
export function NoteEditor(props: NoteEditorProps) {
  const { draft, kind, closed, focus, onChange, onSave, onCancel } = props;
  const { t } = useTranslation(["visits", "common", "errors"]);
  const box = useRef<HTMLTextAreaElement>(null);
  const focusOnOpen = useRef(focus);
  useEffect(() => {
    if (focusOnOpen.current) {
      box.current?.focus();
    }
  }, []);
  const text = TEXT[kind];
  return (
    <form
      noValidate
      className="flex flex-col gap-gutter-lg rounded-xl border border-outline-variant bg-surface-container-low p-5"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      {closed ? (
        <Alert variant="warning" title={t("visits:notes.closedTitle")}>
          {t("visits:notes.closedBody")}
        </Alert>
      ) : null}
      {draft.error && !closed ? (
        <Alert variant="error" title={t("common:saveFailedTitle")}>
          {t(errorKey(draft.error))}
        </Alert>
      ) : null}
      <FieldShell label={t(text.label)} helper={closed ? undefined : t(text.help)}>
        {(a11y) => (
          <Textarea
            {...a11y}
            ref={box}
            rows={6}
            maxLength={CONSULTATION_NOTE_MAX}
            // What is on its way or can no longer be saved must not change.
            readOnly={closed || draft.saving}
            placeholder={t(text.placeholder)}
            value={draft.text}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
      </FieldShell>
      <div className="flex justify-end gap-gutter-sm">
        {onCancel ? (
          <Button variant="ghost" size="sm" disabled={draft.saving} onClick={onCancel}>
            {t(closed ? "common:discard" : "common:cancel")}
          </Button>
        ) : null}
        {closed ? null : (
          <Button type="submit" size="sm" disabled={!draft.dirty} loading={draft.saving}>
            {t(text.save)}
          </Button>
        )}
      </div>
    </form>
  );
}
