import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "./ui/button";
import { Icon } from "./ui/icon";

/** How long "All changes saved" stays before it becomes "Up to date" again. */
const SAVED_MS = 2500;

type SaveActionsProps = {
  /** There are edits to save. Save is off until there are. */
  dirty: boolean;
  /** The request is running. */
  saving: boolean;
  /** The last save went through and nothing has changed since. */
  saved: boolean;
  onDiscard: () => void;
  /** The id of the `<form>` to submit (so Enter in a field saves too)… */
  form?: string;
  /** …or, without a form, what the Save button does. */
  onSave?: () => void;
};

/** True for a moment after a save went through. */
function useJustSaved(saved: boolean): boolean {
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (!saved) {
      setExpired(false);
      return;
    }
    const timer = setTimeout(() => setExpired(true), SAVED_MS);
    return () => clearTimeout(timer);
  }, [saved]);
  return saved && !expired;
}

function SaveState({ dirty, saving, saved }: Pick<SaveActionsProps, "dirty" | "saving" | "saved">) {
  const { t } = useTranslation("common");
  const justSaved = useJustSaved(saved);
  if (saving) {
    return null;
  }
  if (dirty) {
    return (
      <>
        <span aria-hidden="true" className="size-1.5 rounded-full bg-warning" />
        {t("unsaved")}
      </>
    );
  }
  if (justSaved) {
    return (
      <span className="inline-flex items-center gap-1.5 text-on-success-container">
        <Icon name="check_circle" size="sm" className="text-success" />
        {t("allSaved")}
      </span>
    );
  }
  return t("upToDate");
}

/** The page's one Save, in the command bar: quiet until something changes. */
export function SaveActions({ dirty, saving, saved, onDiscard, form, onSave }: SaveActionsProps) {
  const { t } = useTranslation("common");
  return (
    <>
      <span
        role="status"
        className="mr-gutter-xs inline-flex items-center gap-1.5 text-body-sm text-on-surface-variant"
      >
        <SaveState dirty={dirty} saving={saving} saved={saved} />
      </span>
      {dirty ? (
        <Button variant="ghost" size="sm" disabled={saving} onClick={onDiscard}>
          {t("discard")}
        </Button>
      ) : null}
      <Button
        {...(form ? { type: "submit" as const, form } : { onClick: onSave })}
        variant={dirty || saving ? "primary" : "secondary"}
        size="sm"
        loading={saving}
        disabled={!dirty}
      >
        {saving ? t("saving") : t("save")}
      </Button>
    </>
  );
}
