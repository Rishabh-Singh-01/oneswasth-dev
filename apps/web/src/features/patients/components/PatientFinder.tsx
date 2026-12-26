import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { LoadMore } from "../../../components/LoadMore";
import { QueryState } from "../../../components/QueryState";
import { SearchField } from "../../../components/SearchField";
import { Card, CardHeader, CardTitle } from "../../../components/ui/card";
import { useDebouncedValue } from "../../../lib/use-debounced-value";
import { usePatientSearch } from "../api";
import { type PatientAction, PatientsTable } from "./PatientsTable";

type ResultsProps = {
  /** What to look for; everybody when it is empty. */
  query: string;
  /** The heading while nothing is typed. Default: "Recently registered". */
  title?: string;
  /** How many patients there are, for "Showing 25 of 148" while nothing is typed. */
  total?: number | undefined;
  noMatchBody: string;
  /** The "Register patient" action, for a role that may register. */
  register?: ReactNode;
  /** An extra action on each patient, e.g. Add to queue. */
  action?: PatientAction;
  /** Only patients with a due or overdue follow-up. */
  followUpDue?: boolean;
  /** Adds the next follow-up of each patient. */
  withFollowUp?: boolean;
};

/** What to say when the list is empty: nobody found, nobody due, or nobody registered. */
function useEmpty({ query, noMatchBody, register, followUpDue }: ResultsProps) {
  const { t } = useTranslation("patients");
  if (query) {
    return { title: t("list.noMatchTitle", { query }), body: noMatchBody, action: register };
  }
  return followUpDue
    ? { title: t("list.nobodyDue"), body: t("list.nobodyDueBody") }
    : { title: t("list.emptyTitle"), body: t("list.emptyBody"), action: register };
}

function Results(props: ResultsProps) {
  const {
    query,
    title,
    total,
    noMatchBody,
    register,
    action,
    followUpDue = false,
    withFollowUp = false,
  } = props;
  const { t } = useTranslation("patients");
  const search = usePatientSearch(query, followUpDue);
  const empty = useEmpty(props);
  const patients = search.data?.pages.flatMap((p) => p.items) ?? [];
  // "Did you mean": only sent when nobody matches.
  const similar = search.data?.pages[0]?.suggestions ?? [];
  const shown =
    query || followUpDue || total === undefined
      ? t("list.showing", { count: patients.length })
      : t("list.showingOf", { shown: patients.length, total });
  const showing = search.data ? shown : null;
  const heading = query ? t("list.results") : (title ?? t("list.recent"));
  return (
    <Card aria-busy={search.isPlaceholderData}>
      <CardHeader
        actions={
          <p role="status" className="text-body-sm text-on-surface-variant tabular">
            {similar.length > 0 ? t("list.similarOnly") : showing}
          </p>
        }
      >
        <CardTitle>{similar.length > 0 ? t("list.didYouMean") : heading}</CardTitle>
      </CardHeader>
      <QueryState
        query={search}
        isEmpty={() => patients.length === 0 && similar.length === 0}
        empty={{ icon: "person_search", ...empty }}
      >
        {() => (
          <PatientsTable
            patients={similar.length > 0 ? similar : patients}
            action={action}
            withFollowUp={withFollowUp}
          />
        )}
      </QueryState>
      {similar.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-gutter-md border-t border-outline-variant px-gutter-xl py-gutter-md">
          <p className="text-body-sm text-on-surface-variant">{noMatchBody}</p>
          {register}
        </div>
      ) : null}
      <LoadMore query={search} summary={showing} />
    </Card>
  );
}

/**
 * Search box and results, for reception's list and the doctor's search. The text stays in the
 * page's state: it is a name or a mobile, so it never goes into the URL (SEC-PHI-1).
 */
export function PatientFinder({
  text,
  onTextChange,
  idle,
  filter,
  ...results
}: Omit<ResultsProps, "query"> & {
  text: string;
  onTextChange: (text: string) => void;
  /** Shown while nothing is typed, instead of all patients. */
  idle?: ReactNode;
  /** Under the search box, e.g. a switch that narrows the list. */
  filter?: ReactNode;
}) {
  const { t } = useTranslation("patients");
  const query = useDebouncedValue(text.trim());
  return (
    <>
      <SearchField
        label={t("search.label")}
        placeholder={t("search.placeholder")}
        clearLabel={t("search.clear")}
        value={text}
        onValueChange={onTextChange}
      />
      {filter}
      {idle && !query ? idle : <Results query={query} {...results} />}
    </>
  );
}
