import type { ReactNode } from "react";

type PageHeaderProps = {
  title: string;
  /** A status `Badge` shown beside the actions. */
  status?: ReactNode;
  description?: string;
  actions?: ReactNode;
};

/** Full-width white page header bar: title and description on the left, status and actions on the right. */
export function PageHeader({ title, status, description, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-outline-variant bg-surface-container-lowest px-gutter-xl py-gutter-lg">
      <div>
        <h1 className="font-headline text-headline-lg text-on-surface">{title}</h1>
        {description ? (
          <p className="mt-gutter-xs text-body-sm text-on-surface-variant">{description}</p>
        ) : null}
      </div>
      {status || actions ? (
        <div className="flex items-center gap-gutter-md">
          {status}
          {actions}
        </div>
      ) : null}
    </header>
  );
}
