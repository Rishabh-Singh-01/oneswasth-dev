import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { errorKey } from "../lib/api/client";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";
import { DialogBody, DialogFooter } from "./ui/dialog";

/**
 * The form inside a dialog that sends one command: why it was refused, the fields, and the two
 * buttons. While it is being sent, submitting again does nothing.
 */
export function DialogForm({
  action,
  onSubmit,
  onCancel,
  submitLabel,
  cancelLabel,
  destructive = false,
  disabled = false,
  notice,
  children,
}: {
  /** The mutation behind the form, or anything with its state. */
  action: { isPending: boolean; error: unknown };
  onSubmit: () => void;
  onCancel: () => void;
  submitLabel: string;
  /** Default: "Cancel". */
  cancelLabel?: string;
  destructive?: boolean;
  /** Nothing can be sent now. */
  disabled?: boolean;
  /** Above everything else. */
  notice?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation(["common", "errors"]);
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!action.isPending) {
          onSubmit();
        }
      }}
    >
      <DialogBody className="flex flex-col gap-gutter-lg">
        {notice}
        {action.error ? <Alert variant="error">{t(errorKey(action.error))}</Alert> : null}
        {children}
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={onCancel}>
          {cancelLabel ?? t("common:cancel")}
        </Button>
        <Button
          type="submit"
          variant={destructive ? "destructive" : "primary"}
          loading={action.isPending}
          disabled={disabled}
        >
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}
