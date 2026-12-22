import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Card } from "../ui/card";

type AuthSplitLayoutProps = {
  /** A `BrandPanel` (or any element that renders the left side). */
  brand: ReactNode;
  /** A bar above the panel: who is signed in and the sign-out. */
  topBar?: ReactNode;
  /** First row inside the panel, above the heading. */
  panelHeader?: ReactNode;
  title: string;
  subtitle?: string;
  /** Under the panel. */
  below?: ReactNode;
  footer?: ReactNode;
  /** A slightly wider panel. */
  wide?: boolean;
  children: ReactNode;
};

/** Split auth layout: the brand side on the left, one panel centred on the canvas. */
export function AuthSplitLayout({
  brand,
  topBar,
  panelHeader,
  title,
  subtitle,
  below,
  footer,
  wide = false,
  children,
}: AuthSplitLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {brand}
      <main className="flex flex-1 flex-col">
        {topBar ? (
          <div className="flex flex-wrap items-center justify-between gap-gutter-lg px-gutter-lg pt-gutter-xl sm:px-section">
            {topBar}
          </div>
        ) : null}
        <div className="flex flex-1 items-center justify-center px-gutter-lg py-10 sm:px-section">
          <div className={cn("w-full", wide ? "max-w-[30rem]" : "max-w-auth")}>
            <Card>
              <div className="flex flex-col gap-gutter-xl p-gutter-xl sm:p-9">
                {panelHeader}
                <div>
                  <h1 className="font-headline text-headline-lg">{title}</h1>
                  {subtitle ? (
                    <p className="mt-1.5 text-body-md text-on-surface-variant">{subtitle}</p>
                  ) : null}
                </div>
                {children}
              </div>
            </Card>
            {below ? (
              <div className="mt-gutter-xl text-center text-body-sm text-on-surface-variant">
                {below}
              </div>
            ) : null}
          </div>
        </div>
        {footer ? (
          <footer className="flex flex-wrap justify-between gap-gutter-sm px-section pb-gutter-xl text-body-sm text-on-surface-variant">
            {footer}
          </footer>
        ) : null}
      </main>
    </div>
  );
}
