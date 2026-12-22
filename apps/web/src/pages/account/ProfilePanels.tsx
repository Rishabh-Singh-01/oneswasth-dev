import type { MeResponse } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { SettingsPanel, SettingsRow } from "../../components/layout/SettingsPanel";
import { Alert } from "../../components/ui/alert";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Icon } from "../../components/ui/icon";
import { ChangePasswordForm } from "../../features/account";
import { logout } from "../../features/auth";

export function PasswordPanel({ changed, onDone }: { changed: boolean; onDone: () => void }) {
  const { t } = useTranslation(["profile", "auth"]);
  return (
    <SettingsPanel>
      <SettingsRow
        title={t("auth:changePassword.title")}
        help={t("profile:passwordBody")}
        className="md:grid-cols-1"
      >
        {changed ? <Alert variant="success">{t("auth:changePassword.success")}</Alert> : null}
        <ChangePasswordForm forced={false} onDone={onDone} />
      </SettingsRow>
    </SettingsPanel>
  );
}

const BOX =
  "flex flex-wrap items-center gap-gutter-lg rounded-lg border border-outline-variant p-gutter-lg";

/** The user's roles at this clinic, the way to its settings for an owner, and Sign out. */
export function AccessPanel({ me }: { me: MeResponse }) {
  const { t } = useTranslation(["profile", "nav"]);
  return (
    <SettingsPanel>
      <SettingsRow
        title={t("profile:tabs.access")}
        help={t("profile:accessHelp", { clinic: me.clinic.name })}
        className="md:grid-cols-1"
      >
        <div className={BOX}>
          <Icon name="domain" className="text-primary" />
          <div className="min-w-0 flex-1">
            <p className="font-title text-title-sm">{me.clinic.name}</p>
            <div className="mt-gutter-xs flex flex-wrap gap-gutter-sm">
              {me.roles.map((role) => (
                <Badge key={role} variant="secondary">
                  {t(`nav:roles.${role}`)}
                </Badge>
              ))}
            </div>
          </div>
          {me.roles.includes("owner") ? (
            <Button asChild variant="secondary" size="sm" leadingIcon="tune">
              <Link to="/setup">{t("nav:items.clinicSettings")}</Link>
            </Button>
          ) : null}
        </div>
        <div className={BOX}>
          <Icon name="logout" className="text-on-surface-variant" />
          <div className="min-w-0 flex-1">
            <p className="font-title text-title-sm">{t("profile:signOut")}</p>
            <p className="text-body-sm text-on-surface-variant">{t("profile:signOutBody")}</p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void logout()}>
            {t("profile:signOut")}
          </Button>
        </div>
      </SettingsRow>
    </SettingsPanel>
  );
}
