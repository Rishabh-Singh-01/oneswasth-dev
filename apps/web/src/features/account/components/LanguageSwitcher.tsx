import { languages } from "@oneswasth/shared/i18n";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/button";
import { useChangeLanguage } from "../../auth";

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation(["common", "profile"]);
  const change = useChangeLanguage();
  return (
    <fieldset className="m-0 flex flex-col gap-gutter-xs border-0 p-0">
      <legend className="sr-only">{t("common:language.label")}</legend>
      <div className="flex items-center gap-gutter-sm">
        {languages.map((lng) => (
          <Button
            key={lng}
            size="sm"
            variant={i18n.language === lng ? "primary" : "secondary"}
            aria-pressed={i18n.language === lng}
            disabled={change.isPending}
            onClick={() => change.mutate(lng)}
          >
            {t(`common:language.${lng}`)}
          </Button>
        ))}
      </div>
      {change.isError ? (
        <p role="alert" className="text-body-sm text-error">
          {t("profile:languageSaveFailed")}
        </p>
      ) : null}
    </fieldset>
  );
}
