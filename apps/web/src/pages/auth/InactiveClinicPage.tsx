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

const LINK =
  "flex items-center gap-gutter-md rounded-lg px-gutter-md py-2.5 font-medium hover:bg-surface-container-low";

function SupportDetails({ prompt }: { prompt: string }) {
  const { t } = useTranslation("auth");
  return (
    <section
      aria-label={t("inactive.supportDetails")}
      className="overflow-hidden rounded-xl border border-outline-variant"
    >
      <h2 className="border-b border-outline-variant bg-surface-container-low px-gutter-lg py-gutter-md font-title text-title-sm">
        {t("brand.inactive.footer")}
      </h2>
      <div className="flex flex-col gap-gutter-sm p-gutter-lg">
        <p className="text-body-sm text-on-surface-variant">{prompt}</p>
        {supportEmail ? (
          <a className={LINK} href={`mailto:${supportEmail}`}>
            <Icon name="mail" className="text-primary" />
            {t("inactive.supportEmail", { value: supportEmail })}
          </a>
        ) : null}
        {supportPhone ? (
          <a className={LINK} href={`tel:${supportPhone}`}>
            <Icon name="call" className="text-primary" />
            {t("inactive.supportPhone", { value: supportPhone })}
          </a>
        ) : null}
      </div>
    </section>
  );
}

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
      wide
      brand={<AuthBrandPanel variant="inactive" />}
      topBar={
        <>
          <div className="flex items-center gap-gutter-md">
            <Avatar size="sm" name={userName} />
            <div className="min-w-0">
              <p className="truncate font-title text-title-sm">{userName}</p>
              <p className="text-body-sm text-on-surface-variant">{t("inactive.accountActive")}</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" leadingIcon="logout" onClick={() => void logout()}>
            {t("inactive.signOut")}
          </Button>
        </>
      }
      panelHeader={
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <Badge variant="neutral" dot>
              {t(`inactive.status${kind}`)}
            </Badge>
            <Badge variant="outline" icon="domain">
              {clinic?.name}
            </Badge>
          </div>
          <LanguageSwitcher />
        </div>
      }
      title={t(`inactive.title${kind}`)}
      subtitle={t(`inactive.explain${kind}`, { clinic: clinic?.name })}
      below={t("inactive.signedInAs", { name: userName, clinic: clinic?.name })}
    >
      <div className="flex flex-col gap-gutter-sm rounded-lg border border-outline-variant bg-surface-container-low px-gutter-lg py-gutter-md">
        <p className="flex items-start gap-gutter-md text-body-sm">
          <Icon name="verified_user" size="md" className="text-primary" />
          {t("inactive.dataPreserved")}
        </p>
        <p className="flex items-start gap-gutter-md text-body-sm">
          <Icon name="sync" size="md" className="text-primary" />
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
        {showSupport ? <SupportDetails prompt={t("inactive.supportPrompt")} /> : null}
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
