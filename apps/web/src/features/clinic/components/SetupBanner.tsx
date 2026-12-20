import { useTranslation } from "react-i18next";
import { Alert } from "../../../components/ui/alert";
import { useSetup } from "../api";

/**
 * Shown on every owner screen while the clinic is not active: what is left, or that setup is done
 * and only the OneSwasth activation is pending.
 */
export function SetupBanner() {
  const { t } = useTranslation("clinic");
  const setup = useSetup();
  const status = setup.data?.status;
  if (!status || status === "active") {
    return null;
  }
  return (
    <Alert
      variant={status === "pending_activation" ? "info" : "warning"}
      title={t(`setup.status.${status}`)}
      className="rounded-none border-x-0 border-t-0"
    >
      {t(`setup.banner.${status}`)}
    </Alert>
  );
}
