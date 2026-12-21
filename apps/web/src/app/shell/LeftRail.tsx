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
import { Button } from "../../components/ui/button";
import { Icon } from "../../components/ui/icon";
import { logout, roleLabel } from "../../features/auth";
import { type Nav, PROFILE_PATH } from "./nav";

/**
 * The 256px left rail: clinic and role, role-based navigation, then the user block (links to Profile).
 * While the owner is setting up (`setup`) the rail is the reduced setup rail: a "Setup" label over the
 * steps, and Sign out under the user block.
 */
export function LeftRail({
  me,
  nav,
  setup = false,
  onNavigate,
}: {
  me: MeResponse;
  nav: Nav;
  setup?: boolean;
  /** Called after a link is followed (closes the off-canvas rail on small screens). */
  onNavigate?: () => void;
}) {
  const { t } = useTranslation(["nav", "profile"]);
  const role = roleLabel(me.roles);
  const roleName = t(`nav:roles.${role}`);
  const isDoctor = role === "doctor" || role === "ownerDoctor";
  const showSectionTitles = (key: string) =>
    nav.sections.length > 1 || (setup && key === "clinicSetup");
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
          <UserBlock
            asChild
            name={me.user.fullName}
            subtitle={setup ? t("nav:myProfileRole", { role: roleName }) : roleName}
          >
            <NavLink to={PROFILE_PATH} onClick={onNavigate}>
              {setup ? <Icon name="chevron_right" size="md" /> : null}
            </NavLink>
          </UserBlock>
          {setup ? (
            <Button
              variant="tonal"
              leadingIcon="logout"
              className="w-full border border-outline-variant"
              onClick={() => void logout()}
            >
              {t("profile:signOut")}
            </Button>
          ) : null}
        </SideNavFooter>
      }
    >
      {nav.sections.map((section) => (
        <div key={section.key} className="flex flex-col gap-gutter-xs">
          {showSectionTitles(section.key) ? (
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
