import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Icon } from "./icon";
import type { IconName } from "./icon-names";

export function EmptyState({
  icon,
  title,
  body,
  action,
  className,
}: {
  icon: IconName;
  /** Left out in a small card, where the body says it all. */
  title?: ReactNode;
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
      <span className="flex size-12 items-center justify-center rounded-full border border-outline-variant bg-surface-container-low text-on-surface-variant">
        <Icon name={icon} size="xl" />
      </span>
      {title ? <p className="font-title text-title-md text-on-surface">{title}</p> : null}
      {body ? <p className="max-w-md text-body-sm text-on-surface-variant">{body}</p> : null}
      {action ? <div className="mt-gutter-sm">{action}</div> : null}
    </div>
  );
}
