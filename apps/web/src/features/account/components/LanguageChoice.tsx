import { languages } from "@oneswasth/shared/i18n";
import { useTranslation } from "react-i18next";
import { RadioCard, RadioCardGroup } from "../../../components/ui/radio-card";
import { useChangeLanguage } from "../../auth";

/**
 * The language as two cards, for the profile form. Choosing one applies at once and is saved to the
 * account (not part of "Save changes"); a failed save leaves the language as it was and says so.
 */
export function LanguageChoice() {
  const { t, i18n } = useTranslation(["common", "profile"]);
  const change = useChangeLanguage();
  const current = languages.find((l) => l === i18n.language) ?? languages[0];
  return (
    <div className="flex flex-col gap-gutter-xs">
      <RadioCardGroup legend={t("profile:language")} description={t("profile:languageHelp")}>
        {languages.map((lng) => (
          <RadioCard
            key={lng}
            name="language"
            value={lng}
            title={t(`common:language.${lng}`)}
            checked={current === lng}
            disabled={change.isPending}
            onChange={() => change.mutate(lng)}
          />
        ))}
      </RadioCardGroup>
      {change.isError ? (
        <p role="alert" className="text-body-sm text-error">
          {t("profile:languageSaveFailed")}
        </p>
      ) : null}
    </div>
  );
}
