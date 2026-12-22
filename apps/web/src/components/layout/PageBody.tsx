import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

/** The work area under a `CommandBar`: the full width, side padding and the rhythm between panels. */
export function PageBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex w-full flex-1 flex-col gap-gutter-lg px-gutter-lg pt-gutter-lg pb-12 md:px-section md:pt-gutter-xl",
        className,
      )}
      {...props}
    />
  );
}
