import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Card } from "../ui/card";

/** A form panel made of `SettingsRow`s, split by hairlines. */
export function SettingsPanel({ children }: { children: ReactNode }) {
  return (
    <Card>
      <div className="flex flex-col divide-y divide-outline-variant p-5 md:p-panel">{children}</div>
    </Card>
  );
}

type SettingsRowProps = {
  title: string;
  help?: ReactNode;
  /** Replaces the two-column field grid's layout classes. */
  className?: string;
  children: ReactNode;
};

/** The title and help on the left, the fields on the right (stacked below `xl`). */
export function SettingsRow({ title, help, className, children }: SettingsRowProps) {
  return (
    <div className="grid gap-gutter-lg py-panel first:pt-0 last:pb-0 xl:grid-cols-[var(--spacing-srow)_minmax(0,1fr)] xl:gap-section">
      <div>
        <h2 className="font-headline text-headline-md">{title}</h2>
        {help ? <p className="mt-gutter-xs text-body-sm text-on-surface-variant">{help}</p> : null}
      </div>
      <div className={cn("grid content-start gap-gutter-lg md:grid-cols-2", className)}>
        {children}
      </div>
    </div>
  );
}
