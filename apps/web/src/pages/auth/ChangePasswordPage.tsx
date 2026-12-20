import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { AuthCard } from "../../components/AuthCard";
import { Button } from "../../components/ui/button";
import { ChangePasswordForm, LanguageSwitcher } from "../../features/account";
import { logout, ME_KEY } from "../../features/auth";

/** Forced screen: shown while `mustChangePassword` is set; nothing else is reachable. */
export function ChangePasswordPage() {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return (
    <AuthCard
      title={t("changePassword.title")}
      subtitle={t("changePassword.forcedIntro")}
      toolbar={<LanguageSwitcher />}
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
      <Button variant="ghost" onClick={() => void logout()}>
        {t("changePassword.signOut")}
      </Button>
    </AuthCard>
  );
}
