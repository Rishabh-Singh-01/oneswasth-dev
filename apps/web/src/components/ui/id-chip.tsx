/** A record's number (`PAT-1042`) next to its name. A squarer, quieter shape than a status `Badge`. */
export function IdChip({ children }: { children: string }) {
  return (
    <span className="inline-flex h-5.5 items-center whitespace-nowrap rounded-md border border-outline-variant bg-surface-container-low px-1.5 font-label text-label-sm text-on-surface-variant tabular">
      {children}
    </span>
  );
}
