import { type PatientListItem, SEARCH_MAX } from "@oneswasth/shared";
import { type KeyboardEvent, type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { Avatar } from "../../../components/ui/avatar";
import { FieldShell } from "../../../components/ui/field";
import { Icon } from "../../../components/ui/icon";
import { Input } from "../../../components/ui/input";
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

/** The matches and, under them, the way to register someone new. */
function Matches({
  typed,
  onPick,
  register,
}: Pick<PatientPickerProps, "onPick" | "register"> & { typed: string }) {
  const { t } = useTranslation("patients");
  const query = useDebouncedValue(typed.trim());
  const search = usePatientSearch(query);
  const [page] = search.data?.pages ?? [];
  // "Did you mean": only sent when nobody matches.
  const similar = page?.suggestions ?? [];
  const patients = (similar.length > 0 ? similar : (page?.items ?? [])).slice(0, SHOWN);
  const found = query ? t("list.results") : t("list.recent");
  const heading = similar.length > 0 ? t("list.didYouMean") : found;
  return (
    <section
      aria-busy={search.isPlaceholderData}
      aria-label={heading}
      // Takes the focus of a click: Safari gives a button none, and the list would close first.
      tabIndex={-1}
      className="absolute inset-x-0 top-full z-10 mt-gutter-xs flex max-h-64 flex-col rounded-lg border border-outline-variant bg-surface-container-lowest shadow-float focus:outline-none"
    >
      <p
        className="px-gutter-md pt-gutter-sm text-label-sm text-on-surface-variant"
        aria-hidden="true"
      >
        {heading}
      </p>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <QueryState
          query={search}
          isEmpty={() => patients.length === 0}
          empty={{
            icon: "person_search",
            title: query ? t("list.noMatchTitle", { query }) : t("list.emptyTitle"),
          }}
        >
          {() => (
            <ul className="divide-y divide-outline-variant">
              {patients.map((p) => (
                <li key={p.id}>
                  <Option patient={p} onPick={() => onPick(p)} />
                </li>
              ))}
            </ul>
          )}
        </QueryState>
      </div>
      {register ? (
        <div className="flex justify-end border-t border-outline-variant p-gutter-sm">
          {register(typed)}
        </div>
      ) : null}
    </section>
  );
}

type PatientPickerProps = {
  onPick: (patient: PatientListItem) => void;
  /** The way to register someone new, with what was typed so far; left out where that makes no sense. */
  register?: (typed: string) => ReactNode;
  error?: string | undefined;
};

/**
 * Finds one patient as a field of a form; `PatientFinder` is the version for a page. The matches
 * open under the field on a click or while typing. The text stays in state, never in the URL
 * (SEC-PHI-1).
 */
export function PatientPicker({ onPick, register, error }: PatientPickerProps) {
  const { t } = useTranslation("patients");
  const [typed, setTyped] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && isOpen) {
      setIsOpen(false);
    } else if (e.key === "ArrowDown") {
      setIsOpen(true);
    } else if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
      e.preventDefault(); // it would send the form around the field
      setIsOpen(true);
    }
  };
  return (
    // While the matches are open, Escape closes them and not the dialog (`DialogContent`).
    <fieldset
      aria-label={t("picker.label")}
      className="relative min-w-0"
      {...(isOpen ? { "data-escape-closes": "" } : {})}
      onKeyDown={onKeyDown}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setIsOpen(false);
        }
      }}
    >
      <FieldShell label={t("picker.label")} required error={error}>
        {(a11y) => (
          <Input
            {...a11y}
            role="searchbox"
            autoComplete="off"
            autoFocus
            maxLength={SEARCH_MAX}
            placeholder={t(register ? "picker.placeholder" : "picker.placeholderKnown")}
            leading={<Icon name="search" size="md" />}
            value={typed}
            onClick={() => setIsOpen(true)}
            onChange={(e) => {
              setTyped(e.target.value);
              setIsOpen(true);
            }}
          />
        )}
      </FieldShell>
      {isOpen ? <Matches typed={typed} onPick={onPick} register={register} /> : null}
    </fieldset>
  );
}
