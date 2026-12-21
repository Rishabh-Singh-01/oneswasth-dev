import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  /** A status `Badge` shown beside the title. */
  status?: ReactNode;
  description?: string;
  actions?: ReactNode;
  /** Before the title, e.g. a back `IconButton`. */
  leading?: ReactNode;
};

/** Full-width white page header bar: title (with its status) and description on the left, actions on the right. */
export function PageHeader({ title, status, description, actions, leading }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-outline-variant bg-surface-container-lowest px-gutter-xl py-gutter-lg">
      <div className="flex min-w-0 items-center gap-gutter-md">
        {leading}
        <div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <h1 className="font-headline text-headline-lg text-on-surface">{title}</h1>
            {status}
          </div>
          {description ? (
            <p className="mt-gutter-xs text-body-sm text-on-surface-variant">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex items-center gap-gutter-md">{actions}</div> : null}
    </header>
  );
}
