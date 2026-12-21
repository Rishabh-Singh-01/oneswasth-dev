import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PageBody } from "../../components/layout/PageBody";
import { PageHeader } from "../../components/layout/PageHeader";
import { Alert } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import { Card, CardDescription, CardHeader, CardRow, CardTitle } from "../../components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogHeader } from "../../components/ui/dialog";
import { ChangePasswordForm, ProfileDetailsForm } from "../../features/account";
import { isSetupMode, logout, roleLabel, useMe } from "../../features/auth";

export function ProfilePage() {
  const { t } = useTranslation(["profile", "nav", "auth", "common"]);
  const me = useMe().data;
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordChanged, setPasswordChanged] = useState(false);
  if (!me) {
    return null;
  }
  const role = t(`nav:roles.${roleLabel(me.roles)}`);
  // While the owner is setting up, Sign out sits in the rail (as in the design).
  const signOutInRail = isSetupMode(me);

  return (
    <>
      <PageHeader title={t("profile:title")} description={t("profile:description")} />
      <PageBody width="profile">
        <ProfileDetailsForm me={me} role={role} />

        <Card>
          <CardHeader>
            <CardTitle>{t("profile:securityTitle")}</CardTitle>
            <CardDescription>{t("profile:securityDescription")}</CardDescription>
          </CardHeader>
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
          {signOutInRail ? null : (
            <CardRow>
              <p className="text-body-sm text-on-surface-variant">{t("profile:signOutBody")}</p>
              <Button variant="danger" size="sm" leadingIcon="logout" onClick={() => void logout()}>
                {t("profile:signOut")}
              </Button>
            </CardRow>
          )}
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
