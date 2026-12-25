import { type ReactNode, useId } from "react";
import { Avatar } from "./ui/avatar";
import { Card } from "./ui/card";

type SpotlightCardProps = {
  /** The person this is about. */
  name: string;
  /** The line above the name: a status badge, a record number, times. */
  eyebrow: ReactNode;
  /** Facts under the name. */
  facts?: ReactNode;
  /** The primary action first. */
  actions: ReactNode;
  /** More about them, between the facts and the actions. */
  children?: ReactNode;
  /** Context beside them from `xl`, under them below it. */
  aside?: ReactNode;
};

/** The one person that matters now, e.g. the patient being consulted. */
export function SpotlightCard({
  name,
  eyebrow,
  facts,
  actions,
  children,
  aside,
}: SpotlightCardProps) {
  const id = useId();
  return (
    <Card className="border-primary-border">
      <div className="h-1 bg-linear-to-r from-primary to-primary-bright" />
      <section aria-labelledby={id} className="xl:flex">
        <div className="flex min-w-0 flex-1 flex-col gap-gutter-lg p-5 sm:flex-row md:p-panel">
          <Avatar name={name} size="xl" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-gutter-sm text-label-sm text-on-surface-variant tabular">
              {eyebrow}
            </div>
            <h2 id={id} className="mt-gutter-md font-headline text-headline-lg">
              {name}
            </h2>
            {facts ? (
              <p className="mt-gutter-xs text-body-md text-on-surface-variant tabular">{facts}</p>
            ) : null}
            {children ? <div className="mt-gutter-lg">{children}</div> : null}
            <div className="mt-5 flex flex-wrap gap-gutter-sm">{actions}</div>
          </div>
        </div>
        {aside ? (
          <div className="border-outline-variant border-t bg-surface-container-low p-5 empty:hidden md:p-panel xl:w-95 xl:shrink-0 xl:border-t-0 xl:border-l">
            {aside}
          </div>
        ) : null}
      </section>
    </Card>
  );
}
