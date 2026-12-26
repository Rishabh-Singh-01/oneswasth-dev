import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";

export type ChoiceCardProps = Omit<ComponentProps<"input">, "type" | "title"> & {
  title: ReactNode;
  description?: ReactNode;
};

/** The look shared by `RadioCard` and `CheckboxCard`: the checked card gets the primary border and a tint. */
export function ChoiceCard({
  type,
  title,
  description,
  className,
  ...props
}: ChoiceCardProps & { type: "radio" | "checkbox" }) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-gutter-md rounded-lg border border-outline-variant bg-surface-container-lowest px-gutter-lg py-gutter-md transition-colors duration-state-change hover:border-surface-container-highest has-[:checked]:border-primary has-[:checked]:bg-primary-container/30 has-[:checked]:ring-1 has-[:checked]:ring-primary has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/20",
        className,
      )}
    >
      <input type={type} className="size-4 shrink-0 accent-primary" {...props} />
      <span className="min-w-0">
        <span className="block font-title text-title-sm text-on-surface">{title}</span>
        {description ? (
          <span className="block text-body-sm text-on-surface-variant">{description}</span>
        ) : null}
      </span>
    </label>
  );
}
