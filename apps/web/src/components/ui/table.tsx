import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";

export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <div className="relative overflow-x-auto">
      <table className={cn("w-full border-collapse text-body-md", className)} {...props} />
    </div>
  );
}
export function TableHeader({ className, ...props }: ComponentProps<"thead">) {
  return <thead className={cn("bg-surface-container-low", className)} {...props} />;
}
export function TableBody({ className, ...props }: ComponentProps<"tbody">) {
  return <tbody className={cn("divide-y divide-outline-variant", className)} {...props} />;
}
export function TableRow({ className, ...props }: ComponentProps<"tr">) {
  return (
    <tr
      className={cn(
        "transition-colors duration-state-change hover:bg-surface-container-low/40",
        className,
      )}
      {...props}
    />
  );
}
/** Sentence-case headers. */
export function TableHead({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      className={cn(
        "whitespace-nowrap border-b border-outline-variant px-gutter-lg py-2.5 text-left font-label text-label-sm text-on-surface-variant first:pl-gutter-xl last:pr-gutter-xl",
        className,
      )}
      {...props}
    />
  );
}
export function TableCell({ className, ...props }: ComponentProps<"td">) {
  return (
    <td
      className={cn("px-gutter-lg py-gutter-md first:pl-gutter-xl last:pr-gutter-xl", className)}
      {...props}
    />
  );
}

/** Footer under a table: a summary on the left, paging controls (children) on the right. */
export function TablePagination({
  summary,
  children,
  className,
}: {
  summary: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-gutter-md border-t border-outline-variant px-gutter-lg py-gutter-md",
        className,
      )}
    >
      <p className="text-body-sm text-on-surface-variant tabular">{summary}</p>
      {children ? <div className="flex items-center gap-gutter-sm">{children}</div> : null}
    </div>
  );
}

/** A full-width empty row; pass an `EmptyState` as children. */
export function TableEmpty({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colSpan}>{children}</TableCell>
    </TableRow>
  );
}
