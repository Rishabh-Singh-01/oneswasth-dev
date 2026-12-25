import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { errorKey } from "../lib/api/client";
import { Button } from "./ui/button";
import { EmptyState } from "./ui/empty-state";
import { Icon } from "./ui/icon";
import type { IconName } from "./ui/icon-names";
import { Skeleton } from "./ui/skeleton";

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
  empty?: { icon: IconName; title: ReactNode; body?: ReactNode; action?: ReactNode };
  /** What is loaded stays when reading it again fails; the page says that it may be old. */
  keepData?: boolean;
  /** Left out where the page itself shows what is loaded. */
  children?: (data: T) => ReactNode;
};

/**
 * FE-ASYNC-1: every query view has a loading, an error (with Retry) and an empty state.
 * Pipeline problems (401, 403, 503) are routed globally; this shows the rest.
 */
export function QueryState<T>({ query, isEmpty, empty, keepData, children }: QueryStateProps<T>) {
  const { t } = useTranslation(["common", "errors"]);
  if (query.isPending) {
    return (
      <div role="status" className="flex flex-col gap-gutter-md p-gutter-xl">
        <span className="sr-only">{t("common:loading")}</span>
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }
  if (query.data === undefined || (query.isError && !keepData)) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-gutter-md px-gutter-xl py-section text-center"
      >
        <span className="flex size-11 items-center justify-center rounded-full bg-error-container text-error">
          <Icon name="cloud_off" size="xl" />
        </span>
        <div>
          <p className="font-title text-title-md text-on-surface">{t(errorKey(query.error))}</p>
          <p className="mt-gutter-xs text-body-sm text-on-surface-variant">
            {t("common:loadFailedHint")}
          </p>
        </div>
        <Button leadingIcon="refresh" onClick={() => void query.refetch()}>
          {t("common:retry")}
        </Button>
      </div>
    );
  }
  if (empty && isEmpty?.(query.data)) {
    return <EmptyState {...empty} />;
  }
  return <>{children?.(query.data)}</>;
}
