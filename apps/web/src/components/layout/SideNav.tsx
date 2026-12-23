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

/** The rail frame (256px from `lg`), on the dark plane: header, items, then a footer at the bottom. */
export function SideNav({ label, header, footer, className, children }: SideNavProps) {
  return (
    <div
      className={cn(
        "plane-dark flex w-full shrink-0 flex-col justify-between gap-gutter-xl px-gutter-md pt-5 pb-gutter-md lg:w-rail",
        className,
      )}
    >
      <div className="flex flex-col gap-gutter-xs">
        {header}
        <nav aria-label={label} className="flex flex-col">
          {children}
        </nav>
      </div>
      {footer}
    </div>
  );
}
