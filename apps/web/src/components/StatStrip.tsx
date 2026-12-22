import type { ReactNode } from "react";
import { Card } from "./ui/card";

type Stat = { label: string; value: ReactNode; sub?: ReactNode };

type StatStripProps = {
  /** Names the group for assistive tech. */
  label: string;
  stats: readonly Stat[];
  /** The last cell: how far something is. */
  progress: { label: string; done: number; total: number };
};

const CELL = "min-w-0 bg-surface-container-lowest px-gutter-xl py-gutter-lg";

/** Key facts in one panel, split by hairlines: a row from `lg`, two columns below it. */
export function StatStrip({ label, stats, progress }: StatStripProps) {
  const percent = progress.total ? (progress.done / progress.total) * 100 : 0;
  return (
    <Card>
      <section
        aria-label={label}
        className="grid grid-cols-2 gap-px bg-outline-variant lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none"
      >
        {stats.map((stat) => (
          <dl key={stat.label} className={CELL}>
            <dt className="text-body-sm text-on-surface-variant">{stat.label}</dt>
            <dd className="mt-gutter-xs flex flex-wrap items-baseline gap-x-gutter-sm">
              <span className="text-stat tabular">{stat.value}</span>
              {stat.sub ? (
                <span className="min-w-0 wrap-break-word text-label-sm text-on-surface-variant">
                  {stat.sub}
                </span>
              ) : null}
            </dd>
          </dl>
        ))}
        <div className={`${CELL} max-lg:odd:last:col-span-2`}>
          <div className="flex justify-between gap-gutter-sm">
            <span className="text-body-sm text-on-surface-variant">{progress.label}</span>
            <span className="font-label text-label-lg tabular">{`${progress.done} / ${progress.total}`}</span>
          </div>
          <div
            role="progressbar"
            aria-label={progress.label}
            aria-valuemin={0}
            aria-valuemax={progress.total}
            aria-valuenow={progress.done}
            className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface-container"
          >
            <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
          </div>
        </div>
      </section>
    </Card>
  );
}
