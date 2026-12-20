import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { PageBody } from "../../components/layout/PageBody";
import { PageHeader } from "../../components/layout/PageHeader";
import { Alert } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import { Card, CardDescription, CardHeader, CardRow, CardTitle } from "../../components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogHeader } from "../../components/ui/dialog";
import { ChangePasswordForm, LanguageSwitcher, ProfileDetailsForm } from "../../features/account";
import { logout, roleLabel, useMe } from "../../features/auth";

function _Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-gutter-xs">
      <dt className="text-label-sm text-on-surface-variant">{label}</dt>
      <dd className="text-body-md">{children}</dd>
    </div>
  );
}

export function ProfilePage() {
  const { t } = useTranslation(["profile", "nav", "auth", "common"]);
  const me = useMe().data;
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordChanged, setPasswordChanged] = useState(false);
  if (!me) {
    return null;
  }
  const role = t(`nav:roles.${roleLabel(me.roles)}`);
  const isOwner = me.roles.includes("owner");

  return (
    <>
      <PageHeader title={t("profile:title")} description={t("profile:description")} />
      <PageBody width="narrow">
        <ProfileDetailsForm me={me} role={role} />

        <Card>
          <CardHeader>
            <CardTitle>{t("profile:accessTitle")}</CardTitle>
            <CardDescription>{t("profile:accessDescription")}</CardDescription>
          </CardHeader>
          <CardRow>
            <div>
              <p className="font-label text-label-lg">{t("profile:membership")}</p>
              <p className="text-body-sm text-on-surface-variant">
                {t("profile:membershipBody", { role, clinic: me.clinic.name })}
              </p>
            </div>
            {isOwner ? (
              <Button asChild variant="secondary" size="sm">
                <Link to="/setup">{t("profile:openSettings")}</Link>
              </Button>
            ) : null}
          </CardRow>
          <CardRow>
            <div>
              <p className="font-label text-label-lg">{t("profile:language")}</p>
              <p className="text-body-sm text-on-surface-variant">{t("profile:languageHelp")}</p>
            </div>
            <LanguageSwitcher />
          </CardRow>
          <CardRow>
            <div>
              <p className="font-label text-label-lg">{t("auth:changePassword.submit")}</p>
              <p className="text-body-sm text-on-surface-variant">{t("profile:passwordBody")}</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setPasswordOpen(true)}>
              {t("profile:changePassword")}
            </Button>
          </CardRow>
          {passwordChanged ? (
            <div className="px-gutter-xl py-gutter-lg">
              <Alert variant="success">{t("auth:changePassword.success")}</Alert>
            </div>
          ) : null}
          <CardRow>
            <p className="text-body-sm text-on-surface-variant">{t("profile:signOutBody")}</p>
            <Button variant="danger" size="sm" leadingIcon="logout" onClick={() => void logout()}>
              {t("profile:signOut")}
            </Button>
          </CardRow>
        </Card>
      </PageBody>

      <Dialog open={passwordOpen} onOpenChange={setPasswordOpen}>
        <DialogContent>
          <DialogHeader title={t("auth:changePassword.title")} closeLabel={t("common:close")} />
          <DialogBody>
            <ChangePasswordForm
              forced={false}
              onDone={() => {
                setPasswordOpen(false);
                setPasswordChanged(true);
              }}
            />
          </DialogBody>
        </DialogContent>
      </Dialog>
    </>
  );
}
