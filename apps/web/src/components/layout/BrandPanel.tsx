import type { ReactNode } from "react";
import { LogoMark } from "../LogoMark";
import { Icon } from "../ui/icon";

type BrandItem = { icon: string; title: string; body: string };

type BrandPanelProps = {
  /** Wordmark next to the logo tile. */
  name: string;
  /** Small pill at the top right (e.g. "Clinic Portal"). */
  chip: string;
  eyebrow: string;
  headline: string;
  body: string;
  items: readonly BrandItem[];
  /** Bottom strip: an icon and a line (e.g. "Encrypted clinic session"). */
  footer: { icon: string; label: string };
  /** Optional trailing slot in the bottom strip (e.g. a version string). */
  footerMeta?: ReactNode;
};

/** The primary-colour brand and trust panel of the auth screens. All copy comes from props. */
export function BrandPanel({
  name,
  chip,
  eyebrow,
  headline,
  body,
  items,
  footer,
  footerMeta,
}: BrandPanelProps) {
  return (
    <aside className="relative flex flex-col justify-between gap-section overflow-hidden bg-primary p-gutter-xl text-on-primary lg:min-h-screen lg:w-[44%] lg:p-12 xl:w-[42%]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-28 -bottom-28 size-80 rounded-full border border-on-primary/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-44 -bottom-44 size-112 rounded-full border border-on-primary/10"
      />

      <div className="relative z-10 flex items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-md">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-lowest shadow-sm">
            <LogoMark className="size-6 shrink-0" />
          </div>
          <span className="font-headline text-headline-lg">{name}</span>
        </div>
        <span className="inline-flex items-center rounded-full border border-on-primary/20 bg-primary-container/70 px-gutter-md py-gutter-xs font-label text-label-sm">
          {chip}
        </span>
      </div>

      <div className="relative z-10 my-auto flex flex-col gap-gutter-xl py-gutter-lg">
        <div className="flex flex-col gap-gutter-md">
          <p className="font-label text-label-sm tracking-wider text-on-primary/75 uppercase">
            {eyebrow}
          </p>
          <h2 className="font-headline text-display">{headline}</h2>
          <p className="max-w-md text-body-md text-on-primary/85">{body}</p>
        </div>
        <ul className="flex flex-col gap-gutter-lg border-t border-on-primary/15 pt-gutter-lg">
          {items.map((item) => (
            <li key={item.title} className="flex items-start gap-gutter-md">
              <span className="mt-gutter-xs flex size-8 shrink-0 items-center justify-center rounded bg-on-primary/10">
                <Icon name={item.icon} size="md" />
              </span>
              <div>
                <p className="font-title text-title-md">{item.title}</p>
                <p className="mt-gutter-xs text-body-sm text-on-primary/75">{item.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="relative z-10 flex items-center justify-between gap-gutter-md border-t border-on-primary/15 pt-gutter-lg">
        <div className="flex items-center gap-gutter-sm text-on-primary/80">
          <Icon name={footer.icon} size="md" />
          <span className="text-body-sm">{footer.label}</span>
        </div>
        {footerMeta ? (
          <span className="font-mono text-mono-sm text-on-primary/70">{footerMeta}</span>
        ) : null}
      </div>
    </aside>
  );
}
