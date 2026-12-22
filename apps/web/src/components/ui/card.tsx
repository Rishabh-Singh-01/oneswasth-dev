import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";

export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-panel-border bg-surface-container-lowest text-on-surface shadow-panel",
        className,
      )}
      {...props}
    />
  );
}

/** Title and description on the left, optional actions on the right, above a hairline. */
export function CardHeader({
  className,
  actions,
  children,
  ...props
}: ComponentProps<"div"> & { actions?: ReactNode }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-gutter-md border-b border-outline-variant px-gutter-xl py-4.5",
        className,
      )}
      {...props}
    >
      <div className="flex min-w-0 flex-col">{children}</div>
      {actions ? <div className="flex shrink-0 items-center gap-gutter-sm">{actions}</div> : null}
    </div>
  );
}
export function CardTitle({ className, ...props }: ComponentProps<"h2">) {
  return <h2 className={cn("font-headline text-headline-md", className)} {...props} />;
}
export function CardDescription({ className, ...props }: ComponentProps<"p">) {
  return <p className={cn("text-body-sm text-on-surface-variant", className)} {...props} />;
}
export function CardBody({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("p-5 md:p-panel", className)} {...props} />;
}
export function CardFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex items-center justify-end gap-gutter-sm border-t border-outline-variant px-gutter-xl py-gutter-md",
        className,
      )}
      {...props}
    />
  );
}
/** A divided row inside a card: label/description on the left, a control on the right. */
export function CardRow({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-gutter-md border-b border-outline-variant px-gutter-xl py-gutter-lg last:border-b-0",
        className,
      )}
      {...props}
    />
  );
}
