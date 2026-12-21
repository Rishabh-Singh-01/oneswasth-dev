import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "./ui/button";
import { Icon } from "./ui/icon";

type SaveFooterProps = {
  /** There are edits to save. The button is off until there are. */
  dirty: boolean;
  /** The request is running. */
  saving: boolean;
  /** The last save went through and nothing has changed since. */
  saved: boolean;
  /** Called by the button; leave out when the footer sits inside a `<form>` (the button submits). */
  onSave?: () => void;
  /** What the left side says while there is nothing to save. Default: "No unsaved changes". */
  idleHint?: ReactNode;
  /** What the left side says after a save. Default: "Saved". */
  savedLabel?: ReactNode;
  /** The button label while idle. Default: "Save changes". */
  label?: ReactNode;
};

/**
 * The grey bar that closes every editable card: "Saved" or "No unsaved changes" on the left, the
 * Save button on the right (off until something changed, busy while the request runs).
 */
export function SaveFooter({
  dirty,
  saving,
  saved,
  onSave,
  idleHint,
  savedLabel,
  label,
}: SaveFooterProps) {
  const { t } = useTranslation("common");
  return (
    <div className="flex flex-wrap items-center justify-between gap-gutter-md border-t border-outline-variant bg-surface-container-low px-gutter-xl py-gutter-lg">
      <div role="status" className="text-body-sm text-on-surface-variant">
        {saved ? (
          <span className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-success">
            <Icon name="check_circle" size="md" />
            {savedLabel ?? t("saved")}
          </span>
        ) : null}
        {!saved && !dirty ? (idleHint ?? t("noChanges")) : null}
      </div>
      <Button
        {...(onSave ? { onClick: onSave } : { type: "submit" as const })}
        loading={saving}
        disabled={!dirty}
        className="px-gutter-xl"
      >
        {saving ? t("saving") : (label ?? t("save"))}
      </Button>
    </div>
  );
}
