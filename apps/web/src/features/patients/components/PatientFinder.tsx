import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { QueryState } from "../../../components/QueryState";
import { SearchField } from "../../../components/SearchField";
import { Button } from "../../../components/ui/button";
import { Card, CardHeader, CardTitle } from "../../../components/ui/card";
import { TablePagination } from "../../../components/ui/table";
import { useDebouncedValue } from "../../../lib/use-debounced-value";
import { usePatientSearch } from "../api";
import { PatientsTable } from "./PatientsTable";

/**
 * Search box and results, for reception's list and the doctor's search. The text stays in the
 * page's state: it is a name or a mobile, so it never goes into the URL (SEC-PHI-1).
 */
export function PatientFinder({
  text,
  onTextChange,
  title,
  total,
  noMatchBody,
  register,
}: {
  text: string;
  onTextChange: (text: string) => void;
  /** The heading while nothing is typed. */
  title: string;
  /** How many patients there are, for "Showing 25 of 148" while nothing is typed. */
  total?: number | undefined;
  noMatchBody: string;
  /** The "Register patient" action, for a role that may register. */
  register?: ReactNode;
}) {
  const { t } = useTranslation("patients");
  const query = useDebouncedValue(text.trim());
  const search = usePatientSearch(query);
  const patients = search.data?.pages.flatMap((p) => p.items) ?? [];
  // "Did you mean": only sent when nobody matches.
  const similar = search.data?.pages[0]?.suggestions ?? [];
  const shown =
    query || total === undefined
      ? t("list.showing", { count: patients.length })
      : t("list.showingOf", { shown: patients.length, total });
  const showing = search.data ? shown : null;
  const heading = query ? t("list.results") : title;
  return (
    <>
      <SearchField
        label={t("search.label")}
        placeholder={t("search.placeholder")}
        clearLabel={t("search.clear")}
        value={text}
        onValueChange={onTextChange}
      />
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
          empty={{
            icon: "person_search",
            title: query ? t("list.noMatchTitle", { query }) : t("list.emptyTitle"),
            body: query ? noMatchBody : t("list.emptyBody"),
            action: register,
          }}
        >
          {() => <PatientsTable patients={similar.length > 0 ? similar : patients} />}
        </QueryState>
        {similar.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-gutter-md border-t border-outline-variant px-gutter-xl py-gutter-md">
            <p className="text-body-sm text-on-surface-variant">{noMatchBody}</p>
            {register}
          </div>
        ) : null}
        {search.hasNextPage ? (
          <TablePagination summary={showing}>
            <Button
              variant="secondary"
              size="sm"
              loading={search.isFetchingNextPage}
              onClick={() => void search.fetchNextPage()}
            >
              {t("list.loadMore")}
            </Button>
          </TablePagination>
        ) : null}
      </Card>
    </>
  );
}
