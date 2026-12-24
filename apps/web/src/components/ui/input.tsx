import type { VariantProps } from "class-variance-authority";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";
import { controlVariants } from "./control";

const ADORNED =
  "flex w-full items-center gap-gutter-sm rounded-lg border border-outline-variant px-gutter-md text-on-surface transition-colors duration-state-change hover:border-surface-container-highest focus-within:border-primary focus-within:bg-surface-container-lowest focus-within:ring-2 focus-within:ring-primary/20 has-[input[aria-invalid=true]]:border-error has-[input:disabled]:opacity-50";

/** `lg` is the page's search box: taller and white, because it sits on the canvas. */
const SIZES = {
  md: { box: "h-10 bg-input-fill", text: "text-body-md" },
  lg: { box: "h-11 bg-surface-container-lowest", text: "text-body-lg" },
} as const;

type InputProps = Omit<ComponentProps<"input">, "size"> &
  VariantProps<typeof controlVariants> & {
    /** Fixed text joined to the start of the field, e.g. `+91`. */
    addon?: string;
    /** Only for a field with something before or after the value. */
    size?: keyof typeof SIZES;
    /** Icon or text shown inside the field, before the value. */
    leading?: ReactNode;
    /** Action or icon shown inside the field, after the value (e.g. a show/hide button). */
    trailing?: ReactNode;
  };

export function Input({
  className,
  tabular,
  addon,
  size = "md",
  leading,
  trailing,
  ...props
}: InputProps) {
  if (!addon && !leading && !trailing) {
    return <input className={cn(controlVariants({ tabular }), className)} {...props} />;
  }
  return (
    <div className={cn(ADORNED, SIZES[size].box, className)}>
      {addon ? (
        <span className="-ml-gutter-md mr-gutter-xs flex h-full shrink-0 items-center rounded-l-md border-r border-outline-variant bg-surface-container-low px-gutter-md text-body-md text-on-surface-variant tabular">
          {addon}
        </span>
      ) : null}
      {leading ? (
        <span className="flex shrink-0 items-center text-on-surface-variant">{leading}</span>
      ) : null}
      <input
        className={cn(
          "h-full min-w-0 flex-1 bg-transparent placeholder:text-outline focus:outline-none",
          SIZES[size].text,
          tabular && "tabular",
        )}
        {...props}
      />
      {trailing ? (
        <span className="flex shrink-0 items-center text-on-surface-variant">{trailing}</span>
      ) : null}
    </div>
  );
}
