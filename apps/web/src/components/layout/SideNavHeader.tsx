import type { ReactNode } from "react";

type SideNavHeaderProps = {
  logo: ReactNode;
  /** The clinic name under the logo. */
  subtitle: string;
  /** A role `Badge`, shown beside the logo. */
  badge?: ReactNode;
};

export function SideNavHeader({ logo, subtitle, badge }: SideNavHeaderProps) {
  return (
    <div className="flex flex-col gap-gutter-xs px-gutter-sm">
      <div className="flex items-center justify-between gap-gutter-sm">
        {logo}
        {badge}
      </div>
      <p className="text-body-sm text-on-surface-variant">{subtitle}</p>
    </div>
  );
}
