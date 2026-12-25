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
};

/** The one person that matters now, e.g. the patient being consulted. */
export function SpotlightCard({ name, eyebrow, facts, actions, children }: SpotlightCardProps) {
  const id = useId();
  return (
    <Card>
      <section aria-labelledby={id} className="border-t-4 border-primary">
        <div className="flex flex-col gap-gutter-lg p-5 sm:flex-row md:p-panel">
          <Avatar name={name} size="lg" />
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
      </section>
    </Card>
  );
}
