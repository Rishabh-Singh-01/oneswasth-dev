import { languages } from "@oneswasth/shared/i18n";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "../../../components/ui/segmented-control";
import { useChangeLanguage } from "../../auth";

/** The language toggle. A failed save leaves the language unchanged and says so (never shown as saved). */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation(["common", "profile"]);
  const change = useChangeLanguage();
  const current = languages.find((l) => l === i18n.language) ?? languages[0];
  return (
    <div className="flex flex-col items-end gap-gutter-xs">
      <SegmentedControl
        label={t("common:language.label")}
        value={current}
        options={languages.map((lng) => ({ value: lng, label: t(`common:language.${lng}`) }))}
        disabled={change.isPending}
        onValueChange={(lng) => change.mutate(lng)}
      />
      {change.isError ? (
        <p role="alert" className="text-body-sm text-error">
          {t("profile:languageSaveFailed")}
        </p>
      ) : null}
    </div>
  );
}
