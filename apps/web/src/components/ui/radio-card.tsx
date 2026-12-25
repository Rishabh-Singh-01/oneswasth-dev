import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";

/** A group of `RadioCard`s under a legend: a native `fieldset`, so the legend names the group. */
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

type RadioCardProps = Omit<ComponentProps<"input">, "type" | "title"> & {
  title: ReactNode;
  description?: ReactNode;
};

/**
 * One choice as a bordered card with a native radio: the checked card gets the primary border and a
 * tinted fill. Works with `register(...)` of react-hook-form (the ref is a normal prop).
 */
export function RadioCard({ title, description, className, ...props }: RadioCardProps) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-gutter-md rounded-lg border border-outline-variant bg-surface-container-lowest px-gutter-lg py-gutter-md transition-colors duration-state-change hover:border-surface-container-highest has-[:checked]:border-primary has-[:checked]:bg-primary-container/30 has-[:checked]:ring-1 has-[:checked]:ring-primary has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/20",
        className,
      )}
    >
      <input type="radio" className="size-4 shrink-0 accent-primary" {...props} />
      <span className="min-w-0">
        <span className="block font-title text-title-sm text-on-surface">{title}</span>
        {description ? (
          <span className="block text-body-sm text-on-surface-variant">{description}</span>
        ) : null}
      </span>
    </label>
  );
}
