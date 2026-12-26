import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";
import { ChoiceCard, type ChoiceCardProps } from "./choice-card";

/** A group of `RadioCard`s or `CheckboxCard`s under a legend: a native `fieldset`, so the legend names the group. */
export function RadioCardGroup({
  legend,
  description,
  stacked = false,
  className,
  children,
  ...props
}: Omit<ComponentProps<"fieldset">, "title"> & {
  /** Leave out when a heading outside names the group; give `aria-label` then. */
  legend?: ReactNode;
  description?: ReactNode;
  /** One card per row, e.g. in a dialog. */
  stacked?: boolean;
}) {
  return (
    <fieldset className={cn("flex flex-col gap-gutter-xs", className)} {...props}>
      {legend ? (
        <legend className="font-label text-label-lg text-on-surface">{legend}</legend>
      ) : null}
      {description ? <p className="text-body-sm text-on-surface-variant">{description}</p> : null}
      <div
        className={cn("mt-gutter-xs grid grid-cols-1 gap-gutter-sm", !stacked && "sm:grid-cols-2")}
      >
        {children}
      </div>
    </fieldset>
  );
}

/**
 * One choice as a bordered card with a native radio. Works with `register(...)` of react-hook-form
 * (the ref is a normal prop).
 */
export function RadioCard(props: ChoiceCardProps) {
  return <ChoiceCard type="radio" {...props} />;
}
