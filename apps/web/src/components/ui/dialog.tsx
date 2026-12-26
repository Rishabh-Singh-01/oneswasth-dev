import * as DialogPrimitive from "@radix-ui/react-dialog";
import { type ComponentProps, type ReactNode, useRef } from "react";
import { cn } from "../../lib/utils";
import { Icon } from "./icon";
import { IconButton } from "./icon-button";
import type { IconName } from "./icon-names";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent({
  className,
  children,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content>) {
  // Radix returns focus to a `DialogTrigger` only; dialogs opened from state have none.
  const opener = useRef<Element | null>(null);
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="dialog-overlay fixed inset-0 z-50 bg-inverse-surface/60" />
      <DialogPrimitive.Content
        className={cn(
          "dialog-content fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-surface-container-lowest shadow-float",
          className,
        )}
        onOpenAutoFocus={() => {
          opener.current = document.activeElement;
        }}
        onEscapeKeyDown={(event) => {
          // An open list inside the dialog takes Escape first.
          if (event.target instanceof Element && event.target.closest("[data-escape-closes]")) {
            event.preventDefault();
          }
        }}
        onCloseAutoFocus={(event) => {
          if (opener.current instanceof HTMLElement && opener.current.isConnected) {
            event.preventDefault();
            opener.current.focus();
          }
        }}
        {...props}
      >
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

/** Title, optional description and a close button. `closeLabel` is the translated accessible name. */
const iconTones = {
  info: "bg-info-container text-primary",
  success: "bg-success-container text-success",
  warning: "bg-warning-container text-warning",
  error: "bg-error-container text-error",
} as const;

export function DialogHeader({
  title,
  description,
  closeLabel,
  icon,
  tone = "info",
  actions,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  closeLabel: string;
  /** A Material Symbols name shown in a round tile before the title (support, a warning, a removal). */
  icon?: IconName;
  tone?: keyof typeof iconTones;
  /** Quiet buttons beside Close, e.g. Download. */
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-gutter-lg px-gutter-xl pt-gutter-xl",
        className,
      )}
    >
      {icon ? (
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-full",
            iconTones[tone],
          )}
        >
          <Icon name={icon} />
        </span>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-gutter-xs">
        <DialogPrimitive.Title className="font-headline text-headline-md">
          {title}
        </DialogPrimitive.Title>
        {description ? (
          <DialogPrimitive.Description className="text-body-sm text-on-surface-variant">
            {description}
          </DialogPrimitive.Description>
        ) : null}
      </div>
      {actions}
      <DialogPrimitive.Close asChild>
        <IconButton icon="close" label={closeLabel} size="sm" />
      </DialogPrimitive.Close>
    </div>
  );
}
export function DialogBody({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("px-gutter-xl pt-gutter-lg", className)} {...props} />;
}
export function DialogFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex flex-wrap justify-end gap-gutter-sm px-gutter-xl py-gutter-xl",
        className,
      )}
      {...props}
    />
  );
}
