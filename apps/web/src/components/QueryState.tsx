import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { errorKey } from "../lib/api/client";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";
import { EmptyState } from "./ui/empty-state";
import { Spinner } from "./ui/spinner";

/** The part of a TanStack query this component reads, so it also takes a test double. */
type QueryLike<T> = {
  data: T | undefined;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => unknown;
};

export type QueryStateProps<T> = {
  query: QueryLike<T>;
  /** When true for the loaded data, the empty state shows instead of `children`. */
  isEmpty?: (data: T) => boolean;
  empty?: { icon: string; title: ReactNode; body?: ReactNode; action?: ReactNode };
  children: (data: T) => ReactNode;
};

/**
 * FE-ASYNC-1: every query view has a loading, an error (with Retry) and an empty state.
 * Pipeline problems (401, 403, 503) are routed globally; this shows the rest.
 */
export function QueryState<T>({ query, isEmpty, empty, children }: QueryStateProps<T>) {
  const { t } = useTranslation(["common", "errors"]);
  if (query.isPending) {
    return (
      <div role="status" className="flex items-center justify-center gap-gutter-sm py-section">
        <Spinner />
        <span className="text-body-md text-on-surface-variant">{t("common:loading")}</span>
      </div>
    );
  }
  if (query.isError || query.data === undefined) {
    return (
      <Alert
        variant="error"
        action={
          <Button size="sm" variant="secondary" onClick={() => void query.refetch()}>
            {t("common:retry")}
          </Button>
        }
      >
        {t(errorKey(query.error))}
      </Alert>
    );
  }
  if (empty && isEmpty?.(query.data)) {
    return <EmptyState {...empty} />;
  }
  return <>{children(query.data)}</>;
}
