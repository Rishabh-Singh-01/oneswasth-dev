import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { AuthBrandPanel } from "../../components/AuthBrandPanel";
import { AuthSplitLayout } from "../../components/layout/AuthSplitLayout";
import { Button } from "../../components/ui/button";
import { ChangePasswordForm, LanguageSwitcher } from "../../features/account";
import { logout, ME_KEY } from "../../features/auth";

/** Forced screen: shown while `mustChangePassword` is set; nothing else is reachable. */
export function ChangePasswordPage() {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return (
    <AuthSplitLayout
      brand={<AuthBrandPanel variant="login" />}
      topBar={
        <>
          <span className="font-label text-label-sm text-on-surface-variant">
            {t("changePassword.topLabel")}
          </span>
          <div className="flex items-start gap-gutter-md">
            <LanguageSwitcher />
            <Button variant="ghost" onClick={() => void logout()}>
              {t("changePassword.signOut")}
            </Button>
          </div>
        </>
      }
      title={t("changePassword.title")}
      subtitle={t("changePassword.forcedIntro")}
    >
      <ChangePasswordForm
        forced
        onDone={() => {
          // Refresh /me: the flag is now cleared, so the gate lets us into the app.
          void queryClient
            .invalidateQueries({ queryKey: ME_KEY })
            .then(() => navigate("/", { replace: true }));
        }}
      />
    </AuthSplitLayout>
  );
}
