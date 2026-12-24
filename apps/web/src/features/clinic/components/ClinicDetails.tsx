import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { SettingsPanel, SettingsRow } from "../../../components/layout/SettingsPanel";
import { cn } from "../../../lib/utils";

/** The read-only cards of the clinic settings: `<DetailsCard><Detail><Value/></Detail></DetailsCard>`. */
export function DetailsCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <SettingsPanel>
      <SettingsRow title={title}>
        <dl className="col-span-full grid gap-gutter-lg md:grid-cols-2">{children}</dl>
      </SettingsRow>
    </SettingsPanel>
  );
}

export function Detail({
  label,
  tabular = false,
  className,
  children,
}: {
  label: string;
  tabular?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <dt className="font-label text-label-sm text-on-surface-variant">{label}</dt>
      <dd className={cn("mt-gutter-xs", tabular ? "text-mono-sm tabular" : "text-body-md")}>
        {children}
      </dd>
    </div>
  );
}

/** A value, or "Not set" in italics. */
export function Value({ value }: { value: string | undefined }) {
  const { t } = useTranslation("clinic");
  return value ? value : <span className="text-on-surface-variant italic">{t("notSet")}</span>;
}
