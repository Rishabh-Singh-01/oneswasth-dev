import { languages } from "@oneswasth/shared/i18n";
import { useTranslation } from "react-i18next";
import { setLanguage } from "../i18n";
import { Button } from "./ui/button";

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  return (
    <fieldset className="m-0 flex items-center gap-gutter-sm border-0 p-0">
      <legend className="sr-only">{t("language.label")}</legend>
      {languages.map((lng) => (
        <Button
          key={lng}
          size="sm"
          variant={i18n.language === lng ? "primary" : "secondary"}
          aria-pressed={i18n.language === lng}
          onClick={() => void setLanguage(lng)}
        >
          {t(`language.${lng}`)}
        </Button>
      ))}
    </fieldset>
  );
}
