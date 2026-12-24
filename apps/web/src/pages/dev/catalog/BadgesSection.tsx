import { useTranslation } from "react-i18next";
import { Badge } from "../../../components/ui/badge";
import { CountBadge } from "../../../components/ui/count-badge";
import { IdChip } from "../../../components/ui/id-chip";
import { Sample, Section } from "./Section";

const TONES = ["neutral", "info", "success", "warning", "error", "secondary"] as const;
const COUNTS = ["primary", "warning", "neutral"] as const;

export function BadgesSection() {
  const { t } = useTranslation("dev");
  return (
    <Section id="badges" title={t("badges.title")} note={t("badges.note")}>
      <Sample label={t("badges.pills")}>
        <div className="flex flex-wrap items-center gap-gutter-md">
          {TONES.map((tone) => (
            <Badge key={tone} variant={tone}>
              {t(`badges.${tone}`)}
            </Badge>
          ))}
        </div>
      </Sample>
      <Sample label={t("badges.withDot")}>
        <div className="flex flex-wrap items-center gap-gutter-md">
          {TONES.map((tone) => (
            <Badge key={tone} variant={tone} dot>
              {t(`badges.${tone}`)}
            </Badge>
          ))}
          <Badge variant="warning" icon="schedule">
            {t("badges.withIcon")}
          </Badge>
        </div>
      </Sample>
      <Sample label={t("badges.counts")}>
        <div className="flex flex-wrap items-center gap-gutter-md">
          {COUNTS.map((variant, i) => (
            <CountBadge key={variant} variant={variant} count={(i + 1) * 4} decorative />
          ))}
          <CountBadge count={128} label={t("badges.countLabel")} />
          <IdChip>{"PAT-1042"}</IdChip>
        </div>
      </Sample>
    </Section>
  );
}
