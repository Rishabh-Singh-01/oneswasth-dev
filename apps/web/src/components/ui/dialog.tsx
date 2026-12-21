import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Icon } from "./icon";
import { IconButton } from "./icon-button";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent({
  className,
  children,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="dialog-overlay fixed inset-0 z-50 bg-inverse-surface/60" />
      <DialogPrimitive.Content
        className={cn(
          "dialog-content fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-lg border border-outline-variant bg-surface-container-lowest shadow-lg",
          className,
        )}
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
  warning: "bg-warning-container text-warning",
  error: "bg-error-container text-error",
} as const;

export function DialogHeader({
  title,
  description,
  closeLabel,
  icon,
  tone = "info",
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  closeLabel: string;
  /** A Material Symbols name shown in a round tile before the title (support, a warning, a removal). */
  icon?: string;
  tone?: keyof typeof iconTones;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-gutter-md border-b border-outline-variant px-gutter-xl py-gutter-lg",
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
      <DialogPrimitive.Close asChild>
        <IconButton icon="close" label={closeLabel} size="sm" />
      </DialogPrimitive.Close>
    </div>
  );
}
export function DialogBody({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("p-gutter-xl", className)} {...props} />;
}
export function DialogFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex justify-end gap-gutter-sm border-t border-outline-variant px-gutter-xl py-gutter-md",
        className,
      )}
      {...props}
    />
  );
}
