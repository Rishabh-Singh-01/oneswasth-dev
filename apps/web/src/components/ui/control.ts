import { cva } from "class-variance-authority";

/** Shared look of text-entry controls (input, select, textarea): filled to white on focus. */
export const controlVariants = cva(
  "w-full rounded-lg border border-outline-variant bg-surface-container-low/40 px-gutter-md text-body-md text-on-surface placeholder:text-outline transition-colors duration-state-change hover:border-outline focus:border-primary focus:bg-surface-container-lowest focus:outline-none focus:ring-2 focus:ring-primary/20 aria-[invalid=true]:border-error disabled:opacity-50",
  {
    variants: {
      size: { md: "h-10", lg: "h-12" },
      mono: { true: "font-mono tabular", false: "" },
    },
    defaultVariants: { size: "md", mono: false },
  },
);
