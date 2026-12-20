import type { MeResponse } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { NavLink } from "react-router";
import { Logo } from "../../components/Logo";
import { SideNav } from "../../components/layout/SideNav";
import { SideNavFooter } from "../../components/layout/SideNavFooter";
import { SideNavHeader } from "../../components/layout/SideNavHeader";
import { SideNavItem } from "../../components/layout/SideNavItem";
import { UserBlock } from "../../components/layout/UserBlock";
import { Badge } from "../../components/ui/badge";
import { roleLabel } from "../../features/auth";
import { type Nav, PROFILE_PATH } from "./nav";

/** The 256px left rail: clinic and role, role-based navigation, then the user block (links to Profile). */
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
  const role = roleLabel(me.roles);
  const roleName = t(`nav:roles.${role}`);
  const isDoctor = role === "doctor" || role === "ownerDoctor";
  return (
    <SideNav
      label={t("nav:primary")}
      className="min-h-full"
      header={
        <SideNavHeader
          logo={<Logo />}
          subtitle={me.clinic.name}
          badge={<Badge variant={isDoctor ? "info" : "secondary"}>{roleName}</Badge>}
        />
      }
      footer={
        <SideNavFooter>
          <UserBlock asChild name={me.user.fullName} subtitle={roleName}>
            <NavLink to={PROFILE_PATH} onClick={onNavigate} />
          </UserBlock>
        </SideNavFooter>
      }
    >
      {nav.sections.map((section) => (
        <div key={section.key} className="flex flex-col gap-gutter-xs">
          {showSectionTitles ? (
            <p className="px-gutter-md pt-gutter-sm text-label-sm text-on-surface-variant uppercase">
              {t(`nav:sections.${section.key}`)}
            </p>
          ) : null}
          {section.items.map((item) => (
            <SideNavItem key={item.path} asChild icon={item.icon}>
              <NavLink to={item.path} end onClick={onNavigate}>
                {t(`nav:items.${item.label}`)}
              </NavLink>
            </SideNavItem>
          ))}
        </div>
      ))}
    </SideNav>
  );
}
