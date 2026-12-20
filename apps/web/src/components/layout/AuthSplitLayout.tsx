import type { ReactNode } from "react";

type AuthSplitLayoutProps = {
  /** A `BrandPanel` (or any element that renders the left panel). */
  brand: ReactNode;
  /** Top bar of the workspace: a label on the left and a language toggle or user chip on the right. */
  topBar: ReactNode;
  /** Optional block above the heading (e.g. the clinic identity card). */
  aboveTitle?: ReactNode;
  title: string;
  subtitle?: string;
  footer?: ReactNode;
  children: ReactNode;
};

/** Split auth layout: brand panel on the left, white workspace with a centred `max-w-md` column. */
export function AuthSplitLayout({
  brand,
  topBar,
  aboveTitle,
  title,
  subtitle,
  footer,
  children,
}: AuthSplitLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {brand}
      <main className="flex flex-1 flex-col justify-between bg-surface-container-lowest p-gutter-xl lg:p-12">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">{topBar}</div>
        <div className="mx-auto my-auto flex w-full max-w-md flex-col gap-gutter-xl py-section">
          {aboveTitle}
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-on-surface">{title}</h1>
            {subtitle ? <p className="text-body-md text-on-surface-variant">{subtitle}</p> : null}
          </div>
          {children}
        </div>
        <div className="text-center text-body-sm text-on-surface-variant">{footer}</div>
      </main>
    </div>
  );
}
