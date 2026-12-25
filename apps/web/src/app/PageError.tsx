import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useRouteError } from "react-router";
import { FullPageSpinner } from "../components/FullPageSpinner";
import { Button } from "../components/ui/button";
import { EmptyState } from "../components/ui/empty-state";
import { autoReload, mayAutoReload, reloadPage } from "../lib/reload";
import { PageLoadError } from "./lazy-page";

/**
 * Shown instead of the app when a page fails. A page whose file is gone (the tab is older than the
 * last deploy) is fixed by a reload, which happens once by itself. Nothing unsaved is lost: this
 * shows after the navigation, when `useUnsavedGuard` has already asked.
 */
export function PageError() {
  const { t } = useTranslation("common");
  const notLoaded = useRouteError() instanceof PageLoadError;
  const [reloading] = useState(() => notLoaded && mayAutoReload(Date.now()));
  useEffect(() => {
    if (reloading) {
      autoReload(Date.now());
    }
  }, [reloading]);

  if (reloading) {
    return <FullPageSpinner />;
  }
  return (
    <main role="alert" className="flex min-h-screen items-center justify-center">
      <EmptyState
        icon={notLoaded ? "cloud_off" : "error"}
        title={t("pageFailedTitle")}
        body={t(notLoaded ? "loadFailedHint" : "pageCrashedHint")}
        action={
          <Button leadingIcon="refresh" onClick={reloadPage}>
            {t("reload")}
          </Button>
        }
      />
    </main>
  );
}
