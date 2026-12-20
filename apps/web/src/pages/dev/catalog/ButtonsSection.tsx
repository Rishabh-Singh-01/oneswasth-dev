import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/button";
import { IconButton } from "../../../components/ui/icon-button";
import { Sample, Section } from "./Section";

const VARIANTS = ["primary", "secondary", "tonal", "ghost", "danger", "destructive"] as const;
const SIZES = ["sm", "md", "lg"] as const;

export function ButtonsSection() {
  const { t } = useTranslation("dev");
  return (
    <Section id="buttons" title={t("buttons.title")} note={t("buttons.note")}>
      <Sample label={t("buttons.variants")}>
        <div className="flex flex-wrap items-center gap-gutter-md">
          {VARIANTS.map((variant) => (
            <Button key={variant} variant={variant}>
              {t(`buttons.${variant}`)}
            </Button>
          ))}
        </div>
      </Sample>
      <Sample label={t("buttons.sizes")}>
        <div className="flex flex-wrap items-center gap-gutter-md">
          {SIZES.map((size) => (
            <Button key={size} size={size}>
              {t(`buttons.size.${size}`)}
            </Button>
          ))}
        </div>
      </Sample>
      <Sample label={t("buttons.icons")}>
        <div className="flex flex-wrap items-center gap-gutter-md">
          <Button leadingIcon="add">{t("buttons.leading")}</Button>
          <Button size="lg" trailingIcon="arrow_forward">
            {t("buttons.trailing")}
          </Button>
          <IconButton icon="more_vert" label={t("buttons.iconOnly")} />
          <IconButton variant="secondary" icon="add" label={t("buttons.iconOnly")} />
        </div>
      </Sample>
      <Sample label={t("buttons.states")}>
        <div className="flex flex-wrap items-center gap-gutter-md">
          <Button disabled>{t("buttons.disabled")}</Button>
          <Button variant="secondary" disabled>
            {t("buttons.disabled")}
          </Button>
        </div>
      </Sample>
    </Section>
  );
}
