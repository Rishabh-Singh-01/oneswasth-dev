import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/button";
import { errorKey } from "../../../lib/api/client";
import { useResolveCorrection } from "../api";

/** Mark as done / Dismiss for one suggestion. */
export function CorrectionActions({
  correctionId,
  children,
}: {
  correctionId: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation(["patients", "errors"]);
  const resolve = useResolveCorrection();
  const send = (action: "apply" | "dismiss") => resolve.mutate({ correctionId, action });
  return (
    <div className="flex flex-wrap items-center justify-end gap-gutter-sm">
      {resolve.error ? (
        <p role="alert" className="text-body-sm text-error">
          {t(errorKey(resolve.error))}
        </p>
      ) : null}
      {children}
      <Button
        size="xs"
        variant="secondary"
        disabled={resolve.isPending}
        onClick={() => send("apply")}
      >
        {t("patients:corrections.done")}
      </Button>
      <Button
        size="xs"
        variant="ghost"
        disabled={resolve.isPending}
        onClick={() => send("dismiss")}
      >
        {t("patients:corrections.dismiss")}
      </Button>
    </div>
  );
}
