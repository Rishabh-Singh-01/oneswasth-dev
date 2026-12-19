import type { MeResponse } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { NavLink } from "react-router";
import { roleLabel } from "../../auth/roles";
import { logout } from "../../auth/session";
import { LanguageSwitcher } from "../../components/LanguageSwitcher";
import { Logo } from "../../components/Logo";
import { Button } from "../../components/ui/button";
import { Icon } from "../../components/ui/icon";
import { cn } from "../../lib/utils";
import { type Nav, PROFILE_PATH } from "./nav";

const link =
  "flex items-center gap-gutter-md rounded px-gutter-md py-gutter-sm text-label-lg text-on-surface-variant transition-colors duration-(--duration-state) hover:bg-surface-container hover:text-on-surface aria-[current=page]:bg-secondary-container aria-[current=page]:text-on-secondary-container";

/** The 240px left rail: clinic, role, role-based navigation, then the user block. */
export function LeftRail({
  me,
  nav,
  onNavigate,
}: {
  me: MeResponse;
  nav: Nav;
  /** Called after a link is followed (closes the off-canvas rail on small screens). */
  onNavigate?: () => void;
}) {
  const { t } = useTranslation(["nav"]);
  const showSectionTitles = nav.sections.length > 1;
  return (
    <div className="flex h-full flex-col justify-between gap-gutter-xl p-gutter-lg">
      <div className="flex flex-col gap-gutter-xl">
        <div className="flex flex-col gap-gutter-xs px-gutter-sm">
          <Logo />
          <p className="text-body-sm text-on-surface-variant">{me.clinic.name}</p>
          <span className="mt-gutter-xs inline-flex w-fit rounded-full bg-info-container px-gutter-sm py-gutter-xs text-label-sm text-on-info-container">
            {t(`nav:roles.${roleLabel(me.roles)}`)}
          </span>
        </div>
        <nav aria-label={t("nav:primary")} className="flex flex-col gap-gutter-lg">
          {nav.sections.map((section) => (
            <div key={section.key} className="flex flex-col gap-gutter-xs">
              {showSectionTitles ? (
                <p className="px-gutter-md text-label-sm text-on-surface-variant uppercase">
                  {t(`nav:sections.${section.key}`)}
                </p>
              ) : null}
              {section.items.map((item) => (
                <NavLink key={item.path} to={item.path} end className={link} onClick={onNavigate}>
                  <Icon name={item.icon} />
                  {t(`nav:items.${item.label}`)}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
      </div>
      <div className="flex flex-col gap-gutter-md border-t border-outline-variant pt-gutter-lg">
        <div className="px-gutter-sm">
          <p className="text-title-md">{me.user.fullName}</p>
        </div>
        <NavLink to={PROFILE_PATH} className={cn(link)} onClick={onNavigate}>
          <Icon name="account_circle" />
          {t("nav:profile")}
        </NavLink>
        <LanguageSwitcher />
        <Button variant="secondary" leadingIcon="logout" onClick={() => void logout()}>
          {t("nav:signOut")}
        </Button>
      </div>
    </div>
  );
}
