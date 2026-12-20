import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

type SideNavProps = {
  /** Accessible name of the navigation landmark. */
  label: string;
  header: ReactNode;
  footer?: ReactNode;
  className?: string;
  /** The `SideNavItem`s. */
  children: ReactNode;
};

/** The left rail frame (256px from `lg`): header on top, items, then a footer pinned to the bottom. */
export function SideNav({ label, header, footer, className, children }: SideNavProps) {
  return (
    <div
      className={cn(
        "flex w-full shrink-0 flex-col justify-between gap-gutter-xl bg-surface-container-lowest p-gutter-lg lg:w-rail lg:border-r lg:border-outline-variant",
        className,
      )}
    >
      <div className="flex flex-col gap-gutter-xl">
        {header}
        <nav aria-label={label} className="flex flex-col gap-gutter-xs">
          {children}
        </nav>
      </div>
      {footer}
    </div>
  );
}
