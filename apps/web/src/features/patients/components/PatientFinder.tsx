import { type ReactNode, useState } from "react";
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
 * Search box and results, for reception's list and the doctor's search. The text stays in this
 * component: it is a name or a mobile, so it never goes into the URL (SEC-PHI-1).
 */
export function PatientFinder({
  title,
  noMatchBody,
  register,
}: {
  /** The heading while nothing is typed. */
  title: string;
  noMatchBody: string;
  /** The "Register patient" action, for a role that may register. */
  register?: ReactNode;
}) {
  const { t } = useTranslation("patients");
  const [text, setText] = useState("");
  const query = useDebouncedValue(text.trim());
  const search = usePatientSearch(query);
  const patients = search.data?.pages.flatMap((p) => p.items) ?? [];
  const showing = search.data ? t("list.showing", { count: patients.length }) : null;
  return (
    <>
      <SearchField
        label={t("search.label")}
        placeholder={t("search.placeholder")}
        clearLabel={t("search.clear")}
        value={text}
        onValueChange={setText}
      />
      <Card aria-busy={search.isPlaceholderData}>
        <CardHeader
          actions={
            <p role="status" className="text-body-sm text-on-surface-variant tabular">
              {showing}
            </p>
          }
        >
          <CardTitle>{query ? t("list.results") : title}</CardTitle>
        </CardHeader>
        <QueryState
          query={search}
          isEmpty={() => patients.length === 0}
          empty={{
            icon: "person_search",
            title: query ? t("list.noMatchTitle") : t("list.emptyTitle"),
            body: query ? noMatchBody : t("list.emptyBody"),
            action: register,
          }}
        >
          {() => <PatientsTable patients={patients} />}
        </QueryState>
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
