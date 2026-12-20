import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Icon } from "./icon";

export function EmptyState({
  icon,
  title,
  body,
  action,
  className,
}: {
  icon: string;
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-gutter-sm px-gutter-xl py-section text-center",
        className,
      )}
    >
      <Icon name={icon} size="2xl" className="text-on-surface-variant" />
      <p className="font-title text-title-md text-on-surface">{title}</p>
      {body ? <p className="max-w-md text-body-sm text-on-surface-variant">{body}</p> : null}
      {action ? <div className="mt-gutter-sm">{action}</div> : null}
    </div>
  );
}
