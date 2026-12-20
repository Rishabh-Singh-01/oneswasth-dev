import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Avatar } from "../../../components/ui/avatar";
import { Button } from "../../../components/ui/button";
import { EmptyState } from "../../../components/ui/empty-state";
import { SegmentedControl } from "../../../components/ui/segmented-control";
import { Spinner } from "../../../components/ui/spinner";
import { Sample, Section } from "./Section";

const AVATAR_SIZES = ["sm", "md", "lg", "xl"] as const;
type Lang = "en" | "hi";

export function MiscSection() {
  const { t } = useTranslation("dev");
  const [lang, setLang] = useState<Lang>("en");
  return (
    <Section id="misc" title={t("misc.title")}>
      <Sample label={t("misc.avatars")}>
        <div className="flex items-center gap-gutter-md">
          {AVATAR_SIZES.map((size) => (
            <Avatar key={size} size={size} name={t("misc.person")} />
          ))}
          <Avatar tone="secondary" name={t("misc.person")} />
        </div>
      </Sample>
      <Sample label={t("misc.segmented")}>
        <SegmentedControl
          label={t("misc.segmented")}
          value={lang}
          onValueChange={setLang}
          options={[
            { value: "en", label: t("misc.english") },
            { value: "hi", label: t("misc.hindi") },
          ]}
        />
      </Sample>
      <Sample label={t("misc.emptyState")}>
        <div className="rounded-lg border border-outline-variant bg-surface-container-lowest">
          <EmptyState
            icon="event_busy"
            title={t("misc.emptyTitle")}
            body={t("misc.emptyBody")}
            action={<Button variant="secondary">{t("misc.emptyAction")}</Button>}
          />
        </div>
      </Sample>
      <Sample label={t("misc.spinner")}>
        <Spinner />
      </Sample>
    </Section>
  );
}
