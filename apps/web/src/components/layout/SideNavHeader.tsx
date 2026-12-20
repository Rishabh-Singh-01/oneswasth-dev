import type { ReactNode } from "react";

type SideNavHeaderProps = {
  logo: ReactNode;
  /** The clinic name under the logo. */
  subtitle: string;
  /** A role `Badge`, shown top right. */
  badge?: ReactNode;
};

export function SideNavHeader({ logo, subtitle, badge }: SideNavHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-gutter-xs px-gutter-xs">
      <div className="min-w-0">
        {logo}
        <p className="mt-gutter-sm text-body-sm text-on-surface-variant">{subtitle}</p>
      </div>
      {badge ? <div className="shrink-0">{badge}</div> : null}
    </div>
  );
}
