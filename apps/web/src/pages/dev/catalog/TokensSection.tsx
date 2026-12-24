import { useTranslation } from "react-i18next";
import { Icon } from "../../../components/ui/icon";
import { Sample, Section } from "./Section";

const SWATCHES = [
  ["primary", "bg-primary"],
  ["primary-container", "bg-primary-container"],
  ["secondary", "bg-secondary"],
  ["secondary-container", "bg-secondary-container"],
  ["surface", "bg-surface"],
  ["surface-container-low", "bg-surface-container-low"],
  ["surface-container", "bg-surface-container"],
  ["surface-container-high", "bg-surface-container-high"],
  ["on-surface", "bg-on-surface"],
  ["on-surface-variant", "bg-on-surface-variant"],
  ["outline", "bg-outline"],
  ["outline-variant", "bg-outline-variant"],
  ["success", "bg-success"],
  ["success-container", "bg-success-container"],
  ["warning", "bg-warning"],
  ["warning-container", "bg-warning-container"],
  ["error", "bg-error"],
  ["error-container", "bg-error-container"],
  ["info", "bg-info"],
  ["info-container", "bg-info-container"],
  ["input-fill", "bg-input-fill"],
  ["panel-border", "bg-panel-border"],
  ["primary-hover", "bg-primary-hover"],
  ["warning-container-strong", "bg-warning-container-strong"],
  ["monogram", "bg-monogram"],
] as const;

const TYPE = [
  ["display", "font-headline text-display"],
  ["headline-lg", "font-headline text-headline-lg"],
  ["cmd-name", "font-headline text-cmd-name"],
  ["stat", "text-stat tabular"],
  ["headline-md", "font-headline text-headline-md"],
  ["title-md", "font-title text-title-md"],
  ["title-sm", "font-title text-title-sm"],
  ["eyebrow", "text-eyebrow uppercase"],
  ["body-lg", "text-body-lg"],
  ["body-md", "text-body-md"],
  ["body-sm", "text-body-sm"],
  ["label-lg", "font-label text-label-lg"],
  ["label-sm", "font-label text-label-sm"],
  ["mono-sm", "text-mono-sm tabular"],
] as const;

const RADII = [
  ["rounded-sm", "rounded-sm"],
  ["rounded", "rounded"],
  ["rounded-md", "rounded-md"],
  ["rounded-lg", "rounded-lg"],
  ["rounded-xl", "rounded-xl"],
  ["rounded-2xl", "rounded-2xl"],
  ["rounded-full", "rounded-full"],
] as const;

const ICON_SIZES = ["sm", "md", "lg", "xl", "2xl"] as const;

export function TokensSection() {
  const { t } = useTranslation("dev");
  return (
    <Section id="tokens" title={t("tokens.title")} note={t("tokens.note")}>
      <Sample label={t("tokens.colours")}>
        <ul className="grid grid-cols-2 gap-gutter-md sm:grid-cols-4">
          {SWATCHES.map(([name, bg]) => (
            <li key={name} className="flex items-center gap-gutter-sm">
              <span className={`size-8 shrink-0 rounded border border-outline-variant ${bg}`} />
              <span className="min-w-0 truncate text-mono-sm tabular">{name}</span>
            </li>
          ))}
        </ul>
      </Sample>
      <Sample label={t("tokens.type")}>
        <ul className="flex flex-col gap-gutter-sm">
          {TYPE.map(([name, cls]) => (
            <li key={name} className="flex items-baseline gap-gutter-lg">
              <span className="w-28 shrink-0 text-mono-sm tabular text-on-surface-variant">
                {name}
              </span>
              <span className={cls}>{t("tokens.typeSample")}</span>
            </li>
          ))}
        </ul>
      </Sample>
      <Sample label={t("tokens.radius")}>
        <ul className="flex flex-wrap gap-gutter-lg">
          {RADII.map(([name, cls]) => (
            <li key={name} className="flex flex-col items-center gap-gutter-xs">
              <span className={`size-12 border border-outline bg-surface-container ${cls}`} />
              <span className="text-mono-sm tabular">{name}</span>
            </li>
          ))}
        </ul>
      </Sample>
      <Sample label={t("tokens.icons")}>
        <ul className="flex flex-wrap items-end gap-gutter-xl">
          {ICON_SIZES.map((size) => (
            <li key={size} className="flex flex-col items-center gap-gutter-xs">
              <Icon name="stethoscope" size={size} />
              <span className="text-mono-sm tabular">{size}</span>
            </li>
          ))}
        </ul>
      </Sample>
    </Section>
  );
}
