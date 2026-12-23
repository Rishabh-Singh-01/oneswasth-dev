import { cva } from "class-variance-authority";

/** Shared look of text-entry controls (input, select, textarea): a faint fill, white on focus. */
export const controlVariants = cva(
  "h-10 w-full rounded-lg border border-outline-variant bg-input-fill px-gutter-md text-body-md text-on-surface placeholder:text-outline transition-colors duration-state-change hover:border-surface-container-highest focus:border-primary focus:bg-surface-container-lowest focus:outline-none focus:ring-2 focus:ring-primary/20 aria-[invalid=true]:border-error disabled:opacity-50",
  {
    variants: { tabular: { true: "tabular", false: "" } },
    defaultVariants: { tabular: false },
  },
);
