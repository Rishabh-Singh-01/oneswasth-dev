import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

const pageBodyVariants = cva("flex w-full flex-1 flex-col gap-gutter-xl p-page-margin pb-24", {
  variants: {
    width: {
      page: "max-w-page",
      settings: "max-w-settings",
      narrow: "max-w-narrow",
    },
  },
  defaultVariants: { width: "page" },
});

type PageBodyProps = ComponentProps<"div"> & VariantProps<typeof pageBodyVariants>;

/** The content column under a `PageHeader`: page margin, vertical rhythm and a max width. */
export function PageBody({ width, className, ...props }: PageBodyProps) {
  return <div className={cn(pageBodyVariants({ width }), className)} {...props} />;
}
