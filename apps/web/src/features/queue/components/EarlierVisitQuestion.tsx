import type { QueueVisit } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { RadioCard, RadioCardGroup } from "../../../components/ui/radio-card";
import { useVisitText } from "../use-visit-text";

export type Ending = "completed" | "cancelled";
const ENDINGS: readonly Ending[] = ["completed", "cancelled"];

/** A visit left open on an earlier day: how did it end? */
export function EarlierVisitQuestion({
  visit,
  value,
  onChange,
  tried,
}: {
  visit: QueueVisit;
  value: Ending | "";
  onChange: (to: Ending) => void;
  tried: boolean;
}) {
  const { t } = useTranslation("queue");
  const text = useVisitText();
  return (
    <div>
      <RadioCardGroup
        stacked
        legend={t("add.earlierTitle", { date: text.date(visit.clinicDate) })}
        description={t("add.earlierHelp", {
          number: text.number(visit),
          status: t(`status.${visit.status}`),
        })}
      >
        {ENDINGS.map((to) => (
          <RadioCard
            key={to}
            name="earlier"
            value={to}
            checked={value === to}
            onChange={() => onChange(to)}
            title={t(`status.${to}`)}
            description={t(`add.earlier.${to}`)}
          />
        ))}
      </RadioCardGroup>
      {tried && !value ? (
        <p role="alert" className="mt-gutter-xs text-label-sm font-normal text-error">
          {t("add.earlierRequired")}
        </p>
      ) : null}
    </div>
  );
}
