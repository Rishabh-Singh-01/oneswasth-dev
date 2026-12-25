import { cn } from "../../../lib/utils";

/** The place in a waiting list, counted on screen: 1 is next. */
export function QueueRank({ rank }: { rank: number }) {
  return (
    <span
      className={cn(
        "inline-flex size-7 items-center justify-center rounded-lg border text-label-lg tabular",
        rank === 1
          ? "border-primary/15 bg-primary-container text-on-primary-container"
          : "border-outline-variant bg-surface-container-low",
      )}
    >
      {rank}
    </span>
  );
}
