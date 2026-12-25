import { useState } from "react";
import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { SaveActions } from "../../../components/SaveActions";
import { Avatar } from "../../../components/ui/avatar";
import { Button } from "../../../components/ui/button";
import { EmptyState } from "../../../components/ui/empty-state";
import { SegmentedControl } from "../../../components/ui/segmented-control";
import { Skeleton } from "../../../components/ui/skeleton";
import { Spinner } from "../../../components/ui/spinner";
import { Sample, Section } from "./Section";

const AVATAR_SIZES = ["sm", "md", "lg", "xl"] as const;
type Lang = "en" | "hi";

const idle = {
  data: undefined,
  isPending: false,
  isError: false,
  error: null,
  refetch: () => undefined,
};
/** One static example per state of `QueryState`. */
const QUERY_STATES = [
  { key: "loading", query: { ...idle, isPending: true } },
  { key: "error", query: { ...idle, isError: true, error: new Error("catalog") } },
  { key: "empty", query: { ...idle, data: [] as string[] } },
  { key: "data", query: { ...idle, data: ["a", "b", "c"] } },
];

const SAVE_STATES = [
  { key: "idle", dirty: false, saving: false, saved: false },
  { key: "dirty", dirty: true, saving: false, saved: false },
  { key: "saving", dirty: true, saving: true, saved: false },
];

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
          <Avatar tone="soft" name={t("misc.person")} />
          <Avatar tone="outline" name={t("misc.person")} />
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
      <Sample label={t("misc.queryState")}>
        <div className="flex flex-col gap-gutter-md">
          {QUERY_STATES.map(({ key, query }) => (
            <QueryState
              key={key}
              query={query}
              isEmpty={(rows) => rows.length === 0}
              empty={{ icon: "group", title: t("misc.emptyTitle"), body: t("misc.emptyBody") }}
            >
              {(rows) => (
                <p className="text-body-md">{t("misc.queryStateData", { count: rows.length })}</p>
              )}
            </QueryState>
          ))}
        </div>
      </Sample>
      <Sample label={t("misc.spinner")}>
        <Spinner />
      </Sample>
      <Sample label={t("misc.skeleton")}>
        <div className="flex flex-col gap-gutter-md">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      </Sample>
      <Sample label={t("misc.saveActions")}>
        <div className="flex flex-col items-start gap-gutter-md">
          {SAVE_STATES.map(({ key, ...state }) => (
            <div key={key} className="flex items-center gap-gutter-sm">
              <SaveActions {...state} onDiscard={() => undefined} />
            </div>
          ))}
        </div>
      </Sample>
    </Section>
  );
}
