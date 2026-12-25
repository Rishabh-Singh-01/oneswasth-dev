import type { ReactNode } from "react";
import { Avatar } from "../ui/avatar";

type CommandBarProps = {
  title: string;
  /** Before the identity, e.g. a back link. */
  leading?: ReactNode;
  /** A person's name: shows their initials before the title. */
  monogram?: string | undefined;
  /** Beside the title: a status `Badge`, or the day the page shows (`DayNav`). */
  status?: ReactNode;
  /** A muted line of facts after the status. */
  meta?: ReactNode;
  /** Save state, Save and the page's main actions, on the right. */
  actions?: ReactNode;
  /** A `Tabs` bar under the identity row. */
  tabs?: ReactNode;
};

/**
 * The sticky bar that opens every page: who or what this is, its save state and actions on one row,
 * and the section tabs under it.
 */
export function CommandBar({
  title,
  leading,
  monogram,
  status,
  meta,
  actions,
  tabs,
}: CommandBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-outline-variant bg-surface-container-lowest px-gutter-lg pt-gutter-md md:px-section">
      <div className="flex min-h-11 flex-wrap items-center gap-x-gutter-lg gap-y-gutter-sm pb-gutter-md">
        <div className="flex min-w-0 flex-wrap items-center gap-gutter-md">
          {leading}
          {monogram ? <Avatar name={monogram} /> : null}
          <h1 className="font-headline text-cmd-name text-on-surface">{title}</h1>
          {status}
          {meta ? <p className="text-body-sm text-on-surface-variant tabular">{meta}</p> : null}
        </div>
        {actions ? (
          <div className="ml-auto flex flex-wrap items-center justify-end gap-gutter-sm">
            {actions}
          </div>
        ) : null}
      </div>
      {tabs}
    </header>
  );
}
