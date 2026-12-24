import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "./ui/button";
import { TablePagination } from "./ui/table";

export type LoadMoreProps = {
  /** The infinite query behind the table. */
  query: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown };
  /** E.g. "Showing 25 of 148". */
  summary?: ReactNode;
};

/** The footer of a table that loads page by page; nothing once everything is loaded. */
export function LoadMore({ query, summary = null }: LoadMoreProps) {
  const { t } = useTranslation("common");
  if (!query.hasNextPage) {
    return null;
  }
  return (
    <TablePagination summary={summary}>
      <Button
        variant="secondary"
        size="sm"
        loading={query.isFetchingNextPage}
        onClick={() => void query.fetchNextPage()}
      >
        {t("loadMore")}
      </Button>
    </TablePagination>
  );
}
