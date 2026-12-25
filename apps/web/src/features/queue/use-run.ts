import { useTranslation } from "react-i18next";
import { errorKey } from "../../lib/api/client";
import { showToast } from "../../lib/toast";

/**
 * Follows a one-click command: `done` once it is saved, a toast with the reason if it is refused.
 * It takes the promise, not `mutate` callbacks: the row that was clicked is often gone when the
 * answer comes.
 */
export function useRun() {
  const { t } = useTranslation(["errors"]);
  return <R>(request: Promise<R>, done?: (result: R) => void): void => {
    void request.then(done, (e) => showToast({ tone: "error", message: t(errorKey(e)) }));
  };
}
