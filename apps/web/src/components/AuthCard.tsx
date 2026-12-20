import type { ReactNode } from "react";
import { Logo } from "./Logo";

/** The centred card used by the login and forced change-password screens (no rail, no nav). */
export function AuthCard({
  title,
  subtitle,
  toolbar,
  children,
}: {
  title: string;
  subtitle?: string;
  /** Top-right slot; the pages put the language switcher here. */
  toolbar?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-surface p-gutter-xl">
      <div className="mx-auto flex w-full max-w-md justify-end">{toolbar}</div>
      <main className="mx-auto my-gutter-xl w-full max-w-md">
        <section
          aria-labelledby="auth-heading"
          className="flex flex-col gap-gutter-xl rounded-lg border border-outline-variant bg-surface-container-lowest p-section"
        >
          <div className="flex flex-col gap-gutter-sm">
            <Logo />
            <div>
              <h1 id="auth-heading" className="font-headline text-headline-lg text-on-surface">
                {title}
              </h1>
              {subtitle ? (
                <p className="mt-gutter-xs text-body-sm text-on-surface-variant">{subtitle}</p>
              ) : null}
            </div>
          </div>
          {children}
        </section>
      </main>
      <div aria-hidden="true" />
    </div>
  );
}
