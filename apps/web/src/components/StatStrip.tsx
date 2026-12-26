import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import { Card } from "./ui/card";

type Stat = {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  /** The number counts something that is late or wrong. */
  tone?: "error" | undefined;
};

type StatStripProps = {
  /** Names the group for assistive tech. */
  label: string;
  stats: readonly Stat[];
  /** The last cell: how far something is. Without it, and unless every value is a number, the strip holds facts in words, set smaller. */
  progress?: { label: string; done: number; total: number };
};

const CELL =
  "min-w-0 bg-surface-container-lowest px-gutter-xl py-gutter-lg max-lg:odd:last:col-span-2";

function Progress({ label, done, total }: NonNullable<StatStripProps["progress"]>) {
  const percent = total ? (done / total) * 100 : 0;
  return (
    <div className={CELL}>
      <div className="flex justify-between gap-gutter-sm">
        <span className="text-body-sm text-on-surface-variant">{label}</span>
        <span className="font-label text-label-lg tabular">{`${done} / ${total}`}</span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-surface-container"
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/** Key facts in one panel, split by hairlines: a row from `lg`, two columns below it. */
export function StatStrip({ label, stats, progress }: StatStripProps) {
  const isNumbers = progress || stats.every((s) => typeof s.value === "number");
  const valueClass = isNumbers
    ? "text-stat tabular"
    : "min-w-0 wrap-break-word font-title text-title-md tabular";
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
              <span className={cn(valueClass, stat.tone === "error" && "text-on-error-container")}>
                {stat.value}
              </span>
              {stat.sub ? (
                <span className="min-w-0 wrap-break-word text-label-sm text-on-surface-variant">
                  {stat.sub}
                </span>
              ) : null}
            </dd>
          </dl>
        ))}
        {progress ? <Progress {...progress} /> : null}
      </section>
    </Card>
  );
}
