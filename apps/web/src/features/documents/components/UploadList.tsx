import { useTranslation } from "react-i18next";
import { Icon } from "../../../components/ui/icon";
import { IconButton } from "../../../components/ui/icon-button";
import type { IconName } from "../../../components/ui/icon-names";
import { Spinner } from "../../../components/ui/spinner";
import { errorKey } from "../../../lib/api/client";
import { cn } from "../../../lib/utils";
import type { Upload } from "../use-uploads";

const ICON = {
  ready: "description",
  waiting: "schedule",
  saved: "check_circle",
  failed: "error",
} as const satisfies Partial<Record<Upload["state"], IconName>>;

/** Each chosen file and what became of it. */
export function UploadList({
  uploads,
  canRemove,
  onRemove,
}: {
  uploads: readonly Upload[];
  canRemove: boolean;
  onRemove: (id: string) => void;
}) {
  const { t } = useTranslation(["documents", "errors"]);
  return (
    <ul aria-label={t("documents:form.files")} className="flex flex-col gap-gutter-sm">
      {uploads.map(({ id, file, state, error }) => (
        <li
          key={id}
          className="flex items-center gap-gutter-md rounded-lg border border-outline-variant px-gutter-md py-gutter-sm"
        >
          {state === "working" ? (
            <Spinner className="text-icon-lg text-primary" />
          ) : (
            <Icon
              name={ICON[state]}
              className={cn(
                "text-on-surface-variant",
                state === "saved" && "text-success",
                state === "failed" && "text-error",
              )}
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-body-sm font-medium">{file.name}</p>
            <p
              role="status"
              className={cn(
                "text-label-sm",
                state === "failed" ? "text-error" : "text-on-surface-variant",
              )}
            >
              {state === "failed" ? t(errorKey(error)) : t(`documents:state.${state}`)}
            </p>
          </div>
          {canRemove && state !== "saved" ? (
            <IconButton
              icon="close"
              size="sm"
              label={t("documents:form.remove", { name: file.name })}
              onClick={() => onRemove(id)}
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}
