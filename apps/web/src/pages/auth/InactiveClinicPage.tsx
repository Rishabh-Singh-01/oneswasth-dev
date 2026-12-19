import { useTranslation } from "react-i18next";
import { useMe } from "../../auth/useMe";
import { Icon } from "../../components/Icon";
import { LanguageSwitcher } from "../../components/LanguageSwitcher";
import { Logo } from "../../components/Logo";
import { Button } from "../../components/ui/button";
import { logout } from "../../lib/query-client";

const supportEmail = import.meta.env.VITE_SUPPORT_EMAIL;
const supportPhone = import.meta.env.VITE_SUPPORT_PHONE;

/** The access gate for an inactive or suspended clinic. Never says why a suspension happened. */
export function InactiveClinicPage() {
  const { t } = useTranslation("auth");
  const me = useMe();
  const clinic = me.data?.clinic;
  const suspended = clinic?.access === "suspended";
  const kind = suspended ? "Suspended" : "Inactive";
  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <header className="flex items-center justify-between gap-gutter-md border-b border-outline-variant bg-surface-container-lowest px-gutter-xl py-gutter-lg">
        <Logo />
        <div className="flex items-center gap-gutter-md">
          <LanguageSwitcher />
          <Button variant="secondary" leadingIcon="logout" onClick={() => void logout()}>
            {t("inactive.signOut")}
          </Button>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center p-gutter-xl">
        <section
          aria-labelledby="inactive-heading"
          className="flex w-full max-w-lg flex-col gap-gutter-xl rounded-lg border border-outline-variant bg-surface-container-lowest p-section"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-outline-variant pb-gutter-lg">
            <div>
              <p className="text-label-sm text-on-surface-variant">{t("inactive.clinicLabel")}</p>
              <p className="text-title-md">{clinic?.name}</p>
            </div>
            <span className="inline-flex items-center gap-gutter-xs rounded-full bg-warning-container px-gutter-md py-gutter-xs text-label-sm text-on-warning-container">
              <Icon name="pause_circle" className="text-[16px]" />
              {t(`inactive.status${kind}`)}
            </span>
          </div>
          <div className="flex flex-col gap-gutter-md">
            <h1 id="inactive-heading" className="font-headline text-headline-lg">
              {t(`inactive.title${kind}`)}
            </h1>
            <p className="text-body-md text-on-surface-variant">
              {t(`inactive.explain${kind}`, { clinic: clinic?.name })}
            </p>
          </div>
          <div className="flex flex-col gap-gutter-md rounded border border-outline-variant bg-surface-container-low p-gutter-lg">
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
            <Button
              variant="secondary"
              leadingIcon="refresh"
              disabled={me.isFetching}
              onClick={() => void me.refetch()}
            >
              {me.isFetching ? t("inactive.checking") : t("inactive.checkAgain")}
            </Button>
            {clinic ? (
              <p className="font-mono text-mono-sm text-on-surface-variant">
                {t("inactive.ref", { code: clinic.code })}
              </p>
            ) : null}
          </div>
        </section>
      </main>
    </div>
  );
}
