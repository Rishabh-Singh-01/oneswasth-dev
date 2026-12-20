import { useState } from "react";
import { useTranslation } from "react-i18next";
import { AuthBrandPanel } from "../../components/AuthBrandPanel";
import { AuthSplitLayout } from "../../components/layout/AuthSplitLayout";
import { Avatar } from "../../components/ui/avatar";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Icon } from "../../components/ui/icon";
import { config } from "../../config";
import { LanguageSwitcher } from "../../features/account";
import { logout, useMe } from "../../features/auth";

const { email: supportEmail, phone: supportPhone } = config.support;

/** The access gate for an inactive or suspended clinic. Never says why a suspension happened. */
export function InactiveClinicPage() {
  const { t } = useTranslation("auth");
  const me = useMe();
  const [showSupport, setShowSupport] = useState(false);
  const clinic = me.data?.clinic;
  const userName = me.data?.user.fullName ?? "";
  const kind = clinic?.access === "suspended" ? "Suspended" : "Inactive";
  return (
    <AuthSplitLayout
      brand={<AuthBrandPanel variant="inactive" />}
      topBar={
        <>
          <div className="flex items-center gap-gutter-sm">
            <Avatar name={userName} />
            <div className="min-w-0">
              <p className="truncate font-title text-title-md">{userName}</p>
              <p className="flex items-center gap-gutter-xs text-body-sm text-on-surface-variant">
                <span aria-hidden="true" className="size-2 rounded-full bg-success" />
                {t("inactive.accountActive")}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-gutter-md">
            <LanguageSwitcher />
            <Button variant="secondary" leadingIcon="logout" onClick={() => void logout()}>
              {t("inactive.signOut")}
            </Button>
          </div>
        </>
      }
      aboveTitle={
        <div className="flex flex-wrap items-center justify-between gap-gutter-md rounded-lg border border-outline-variant bg-surface-container-low/50 px-gutter-lg py-gutter-md">
          <div className="min-w-0">
            <p className="text-label-sm text-on-surface-variant">{t("inactive.clinicLabel")}</p>
            <p className="truncate font-title text-title-md">{clinic?.name}</p>
          </div>
          <Badge variant="warning" icon="pause_circle">
            {t(`inactive.status${kind}`)}
          </Badge>
        </div>
      }
      title={t(`inactive.title${kind}`)}
      subtitle={t(`inactive.explain${kind}`, { clinic: clinic?.name })}
      footer={t("inactive.signedInAs", { name: userName, clinic: clinic?.name })}
    >
      <div className="flex flex-col gap-gutter-md rounded-lg border border-outline-variant bg-surface-container-low px-gutter-lg py-gutter-md">
        <p className="flex items-start gap-gutter-md text-body-sm">
          <Icon name="verified_user" className="text-primary" />
          {t("inactive.dataPreserved")}
        </p>
        <p className="flex items-start gap-gutter-md text-body-sm">
          <Icon name="sync" className="text-primary" />
          {t(`inactive.accessReturns${kind}`)}
        </p>
      </div>
      <div className="flex flex-col gap-gutter-md">
        <Button
          size="lg"
          leadingIcon="support_agent"
          aria-expanded={showSupport}
          onClick={() => setShowSupport((v) => !v)}
        >
          {t("inactive.contactSupport")}
        </Button>
        {showSupport ? (
          <section
            aria-label={t("inactive.supportDetails")}
            className="flex flex-col gap-gutter-sm rounded-lg border border-outline-variant px-gutter-lg py-gutter-md"
          >
            <p className="text-body-sm text-on-surface-variant">{t("inactive.supportPrompt")}</p>
            {supportEmail ? (
              <a
                className="text-label-lg text-primary hover:underline"
                href={`mailto:${supportEmail}`}
              >
                {t("inactive.supportEmail", { value: supportEmail })}
              </a>
            ) : null}
            {supportPhone ? (
              <a
                className="text-label-lg text-primary hover:underline"
                href={`tel:${supportPhone}`}
              >
                {t("inactive.supportPhone", { value: supportPhone })}
              </a>
            ) : null}
          </section>
        ) : null}
        <Button
          variant="secondary"
          size="lg"
          leadingIcon="refresh"
          disabled={me.isFetching}
          onClick={() => void me.refetch()}
        >
          {me.isFetching ? t("inactive.checking") : t("inactive.checkAgain")}
        </Button>
      </div>
    </AuthSplitLayout>
  );
}
