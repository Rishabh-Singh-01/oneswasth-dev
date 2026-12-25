import type { ReactNode } from "react";
import { LogoMark } from "../LogoMark";
import { Icon } from "../ui/icon";
import type { IconName } from "../ui/icon-names";

type BrandItem = { icon: IconName; title: string; body: string };

type BrandPanelProps = {
  /** Wordmark next to the logo. */
  name: string;
  /** Small pill at the top right (e.g. "Clinic portal"). */
  chip: string;
  eyebrow: string;
  headline: string;
  body: string;
  /** A decorative glimpse of the product, above the items. */
  preview?: ReactNode;
  items: readonly BrandItem[];
  /** Bottom strip: an icon and a line (e.g. "Encrypted clinic session"). */
  footer: { icon: IconName; label: string };
};

/**
 * The navy brand and trust side of the auth screens. All copy comes from props. Below `lg` it is
 * only the header row.
 */
export function BrandPanel({
  name,
  chip,
  eyebrow,
  headline,
  body,
  preview,
  items,
  footer,
}: BrandPanelProps) {
  return (
    <aside className="plane-dark brand-plane flex flex-col px-section py-section lg:min-h-screen lg:w-[44%] lg:px-14 lg:py-12 xl:w-[46%]">
      <div className="relative z-10 flex items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-2.5">
          <LogoMark className="size-6 shrink-0" />
          <span className="font-headline text-wordmark">{name}</span>
        </div>
        <span className="rounded-full bg-secondary-container px-gutter-sm py-0.5 text-eyebrow text-on-secondary-container">
          {chip}
        </span>
      </div>

      <div className="relative z-10 hidden max-w-[29rem] flex-1 flex-col justify-center gap-10 py-12 lg:flex">
        <div>
          <p className="text-eyebrow text-primary uppercase">{eyebrow}</p>
          <h2 className="mt-gutter-lg font-headline text-display">{headline}</h2>
          <p className="mt-gutter-lg max-w-[25rem] text-body-md text-on-surface-variant">{body}</p>
        </div>
        {preview}
        <ul className="flex flex-col gap-5">
          {items.map((item) => (
            <li key={item.title} className="flex gap-gutter-lg">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-outline-variant bg-surface-container text-on-secondary-container">
                <Icon name={item.icon} size="md" />
              </span>
              <div>
                <p className="font-title text-title-sm">{item.title}</p>
                <p className="mt-0.5 text-body-sm text-on-surface-variant">{item.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="relative z-10 hidden items-center gap-gutter-sm text-body-sm text-on-surface-variant lg:flex">
        <Icon name={footer.icon} size="sm" />
        <span>{footer.label}</span>
      </div>
    </aside>
  );
}
