import type { PatientListItem } from "@oneswasth/shared";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { SearchField } from "../../../components/SearchField";
import { Avatar } from "../../../components/ui/avatar";
import { useDebouncedValue } from "../../../lib/use-debounced-value";
import { usePatientSearch } from "../api";
import { usePatientText } from "../use-patient-text";

/** More than these are found faster by typing more. */
const SHOWN = 6;

function Option({ patient, onPick }: { patient: PatientListItem; onPick: () => void }) {
  const text = usePatientText();
  return (
    <button
      type="button"
      onClick={onPick}
      className="flex w-full items-center gap-gutter-md px-gutter-md py-gutter-sm text-left transition-colors duration-state-change hover:bg-surface-container-low"
    >
      <Avatar name={patient.fullName} size="sm" tone="soft" />
      <span className="min-w-0">
        <span className="block font-semibold wrap-break-word">{patient.fullName}</span>
        <span className="block text-body-sm text-on-surface-variant tabular">
          {[text.number(patient), text.facts(patient)].filter(Boolean).join(" · ")}
        </span>
      </span>
    </button>
  );
}

/**
 * Finds one patient inside a dialog; `PatientFinder` is the version for a page. The text stays in
 * state, never in the URL (SEC-PHI-1).
 */
export function PatientPicker({
  onPick,
  register,
}: {
  onPick: (patient: PatientListItem) => void;
  /** The way to register someone new, with what was typed so far. */
  register: (typed: string) => ReactNode;
}) {
  const { t } = useTranslation("patients");
  const [typed, setTyped] = useState("");
  const query = useDebouncedValue(typed.trim());
  const search = usePatientSearch(query);
  const [page] = search.data?.pages ?? [];
  // "Did you mean": only sent when nobody matches.
  const similar = page?.suggestions ?? [];
  const patients = (similar.length > 0 ? similar : (page?.items ?? [])).slice(0, SHOWN);
  const heading = query ? t("list.results") : t("list.recent");
  return (
    <div className="flex flex-col gap-gutter-md">
      <SearchField
        label={t("search.label")}
        placeholder={t("search.placeholder")}
        clearLabel={t("search.clear")}
        value={typed}
        onValueChange={setTyped}
      />
      <section
        aria-busy={search.isPlaceholderData}
        aria-label={similar.length > 0 ? t("list.didYouMean") : heading}
      >
        <p className="mb-gutter-xs text-label-sm text-on-surface-variant" aria-hidden="true">
          {similar.length > 0 ? t("list.didYouMean") : heading}
        </p>
        <QueryState
          query={search}
          isEmpty={() => patients.length === 0}
          empty={{
            icon: "person_search",
            title: query ? t("list.noMatchTitle", { query }) : t("list.emptyTitle"),
          }}
        >
          {() => (
            <ul className="divide-y divide-outline-variant overflow-hidden rounded-lg border border-outline-variant">
              {patients.map((p) => (
                <li key={p.id}>
                  <Option patient={p} onPick={() => onPick(p)} />
                </li>
              ))}
            </ul>
          )}
        </QueryState>
      </section>
      <div className="flex justify-end">{register(typed)}</div>
    </div>
  );
}
