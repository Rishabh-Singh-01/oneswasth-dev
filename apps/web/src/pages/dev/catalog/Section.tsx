import type { ReactNode } from "react";

/** One catalog section: a heading, an optional note and its samples. */
export function Section({
  id,
  title,
  note,
  children,
}: {
  id: string;
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col gap-gutter-xs">
        <h2 id={id} className="font-headline text-headline-md">
          {title}
        </h2>
        {note ? <p className="text-body-sm text-on-surface-variant">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** A labelled sample inside a section. */
export function Sample({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-gutter-sm">
      <p className="font-label text-label-sm text-on-surface-variant">{label}</p>
      {children}
    </div>
  );
}
