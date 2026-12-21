import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Alert } from "../../../components/ui/alert";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { useSetup } from "../api";
import { progressOf } from "../setup-progress";

/**
 * Shown on every owner setup screen while the clinic is not active: how far setup is, what comes
 * next, and a way back to the summary. `note` is what matters on this particular screen.
 */
export function SetupBanner({ note }: { note: string }) {
  const { t } = useTranslation("clinic");
  const setup = useSetup();
  if (!setup.data || setup.data.status === "active") {
    return null;
  }
  const { done, total, next } = progressOf(setup.data);
  const title = next
    ? t("setup.banner.progress", { done, total, next: t(`setup.next.${next.item}`) })
    : t("setup.banner.allDone", { total });
  return (
    <Alert
      variant="progress"
      title={
        <span className="flex flex-wrap items-center gap-gutter-sm">
          {title}
          <Badge variant="warning">{t("setup.inactive")}</Badge>
        </span>
      }
      action={
        <Button asChild variant="ghost" size="sm">
          <Link to="/setup">{t("setup.viewSummary")}</Link>
        </Button>
      }
    >
      <span className="text-body-sm text-on-surface-variant">{note}</span>
    </Alert>
  );
}
