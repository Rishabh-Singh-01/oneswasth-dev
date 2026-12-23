import { useTranslation } from "react-i18next";
import { Avatar } from "./ui/avatar";
import { Badge } from "./ui/badge";

const WAITING = ["first", "second"] as const;

/** A made-up live queue on the sign-in screen's brand side. Decorative, so hidden from AT. */
export function QueuePreview() {
  const { t } = useTranslation("auth");
  return (
    <div
      aria-hidden="true"
      className="rounded-xl border border-outline-variant bg-surface-container-low/70 p-gutter-lg"
    >
      <div className="mb-gutter-md flex items-center justify-between gap-gutter-md">
        <span className="text-label-sm text-on-surface-variant">{t("brand.preview.title")}</span>
        <Badge variant="success" dot>
          {t("brand.preview.available")}
        </Badge>
      </div>
      <div className="flex flex-col gap-gutter-sm">
        <div className="flex items-center gap-gutter-md rounded-lg bg-secondary-container px-gutter-md py-gutter-sm">
          <Avatar size="sm" name={t("brand.preview.current.name")} />
          <span className="flex-1 font-title text-title-sm">{t("brand.preview.current.name")}</span>
          <span className="text-label-sm text-on-secondary-container">
            {t("brand.preview.current.detail")}
          </span>
        </div>
        {WAITING.map((key, i) => (
          <div key={key} className="flex items-center gap-gutter-md px-gutter-md py-1.5">
            <span className="flex size-7 items-center justify-center rounded-lg border border-surface-container-high bg-surface-container-low text-label-sm tabular">
              {i + 1}
            </span>
            <span className="flex-1 text-body-sm">{t(`brand.preview.${key}.name`)}</span>
            <span className="text-body-sm text-on-surface-variant tabular">
              {t(`brand.preview.${key}.detail`)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
