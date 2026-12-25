import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { errorKey } from "../lib/api/client";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from "./ui/dialog";
import type { IconName } from "./ui/icon-names";

export type ConfirmDialogProps = {
  open: boolean;
  /** Cancel, Escape, the close button or a click outside. Also reset the mutation here. */
  onClose: () => void;
  title: string;
  /** A Material Symbols name. */
  icon: IconName;
  tone: "info" | "success" | "warning" | "error";
  confirmLabel: string;
  /** Default: "Cancel". */
  cancelLabel?: string;
  /** The action takes something away: a red button. */
  destructive?: boolean;
  /** The mutation behind the confirm button. */
  action: { isPending: boolean; error: unknown };
  onConfirm: () => void;
  /** What will happen. */
  children: ReactNode;
};

/** Asks before an action, runs it, and stays open with the reason if it fails. */
export function ConfirmDialog({
  open,
  onClose,
  title,
  icon,
  tone,
  confirmLabel,
  cancelLabel,
  destructive = false,
  action,
  onConfirm,
  children,
}: ConfirmDialogProps) {
  const { t } = useTranslation(["common", "errors"]);
  return (
    <Dialog open={open} onOpenChange={(o) => (o ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader icon={icon} tone={tone} title={title} closeLabel={t("common:close")} />
        <DialogBody className="flex flex-col gap-gutter-md">
          {children}
          {action.error ? <Alert variant="error">{t(errorKey(action.error))}</Alert> : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            {cancelLabel ?? t("common:cancel")}
          </Button>
          <Button
            variant={destructive ? "destructive" : "primary"}
            loading={action.isPending}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
