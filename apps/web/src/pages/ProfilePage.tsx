import { formatIndianMobile } from "@oneswasth/shared";
import { languages } from "@oneswasth/shared/i18n";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { useChangeLanguage } from "../auth/language";
import { roleLabel } from "../auth/roles";
import { logout } from "../auth/session";
import { useMe } from "../auth/use-me";
import { ChangePasswordForm } from "../components/ChangePasswordForm";
import { Alert } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";

export function ProfilePage() {
  const { t, i18n } = useTranslation(["profile", "nav", "auth", "common"]);
  const me = useMe().data;
  const change = useChangeLanguage();
  const [passwordChanged, setPasswordChanged] = useState(0);
  const langId = useId();
  if (!me) {
    return null;
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-gutter-xl">
      <h1 className="font-headline text-headline-lg">{t("profile:title")}</h1>

      <Card>
        <CardHeader>
          <CardTitle>{t("profile:details")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-gutter-md">
          <dl className="grid grid-cols-[auto_1fr] gap-x-gutter-xl gap-y-gutter-sm text-body-md">
            <dt className="text-on-surface-variant">{t("profile:fullName")}</dt>
            <dd>{me.user.fullName}</dd>
            <dt className="text-on-surface-variant">{t("profile:mobile")}</dt>
            <dd className="font-mono text-mono-sm">{formatIndianMobile(me.user.mobileE164)}</dd>
            {me.user.email ? (
              <>
                <dt className="text-on-surface-variant">{t("profile:email")}</dt>
                <dd>{me.user.email}</dd>
              </>
            ) : null}
            <dt className="text-on-surface-variant">{t("profile:clinic")}</dt>
            <dd>{me.clinic.name}</dd>
            <dt className="text-on-surface-variant">{t("profile:roles")}</dt>
            <dd>{t(`nav:roles.${roleLabel(me.roles)}`)}</dd>
          </dl>
          <p className="text-body-sm text-on-surface-variant">{t("profile:detailsNote")}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("profile:language")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-gutter-sm">
          <label htmlFor={langId} className="sr-only">
            {t("profile:language")}
          </label>
          <select
            id={langId}
            value={i18n.language}
            disabled={change.isPending}
            onChange={(e) => {
              const lng = languages.find((l) => l === e.target.value);
              if (lng) {
                change.mutate(lng);
              }
            }}
            className="h-10 w-full max-w-xs rounded-base border border-outline-variant bg-surface-container-lowest px-gutter-md text-body-md"
          >
            {languages.map((lng) => (
              <option key={lng} value={lng}>
                {t(`common:language.${lng}`)}
              </option>
            ))}
          </select>
          <p className="text-body-sm text-on-surface-variant">{t("profile:languageHelp")}</p>
          {change.isError ? <Alert variant="error">{t("profile:languageSaveFailed")}</Alert> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("profile:security")}</CardTitle>
        </CardHeader>
        <CardContent className="flex max-w-md flex-col gap-gutter-lg">
          {passwordChanged > 0 ? (
            <Alert variant="success">{t("auth:changePassword.success")}</Alert>
          ) : null}
          <ChangePasswordForm
            key={passwordChanged}
            forced={false}
            onDone={() => setPasswordChanged((n) => n + 1)}
          />
        </CardContent>
      </Card>

      <div>
        <Button variant="secondary" leadingIcon="logout" onClick={() => void logout()}>
          {t("profile:signOut")}
        </Button>
      </div>
    </div>
  );
}
