import type { MeResponse } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link, matchPath, NavLink, useLocation } from "react-router";
import { Logo } from "../../components/Logo";
import { SideNav } from "../../components/layout/SideNav";
import { SideNavFooter } from "../../components/layout/SideNavFooter";
import { SideNavHeader } from "../../components/layout/SideNavHeader";
import { SideNavItem } from "../../components/layout/SideNavItem";
import { UserBlock } from "../../components/layout/UserBlock";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Icon } from "../../components/ui/icon";
import { isSetupMode, logout } from "../../features/auth";
import { useDueCount } from "../../features/follow-ups";
import { useWaitingCount } from "../../features/queue";
import { PROFILE_PATH, type Rail } from "./nav";

/** The rail items that show how many patients wait. */
const QUEUES = new Set(["queue", "myQueue"]);
/** Those that show how many follow-ups are due. */
const FOLLOW_UPS = new Set(["followUps", "myFollowUps"]);

/**
 * The 256px navy rail: the clinic and current workspace, that workspace's navigation, then the user
 * block (links to the profile) and Sign out.
 */
export function LeftRail({
  me,
  rail,
  onNavigate,
}: {
  me: MeResponse;
  rail: Rail;
  /** Called after a link is followed (closes the off-canvas rail on small screens). */
  onNavigate?: () => void;
}) {
  const { t } = useTranslation(["nav", "profile"]);
  const { pathname } = useLocation();
  const waiting = useWaitingCount(me.roles, !isSetupMode(me));
  const due = useDueCount(!isSetupMode(me) && me.roles.some((r) => r !== "owner"));
  const countOf = (label: string) => {
    if (QUEUES.has(label)) {
      return waiting;
    }
    return FOLLOW_UPS.has(label) ? due : undefined;
  };
  const role = t(`nav:workspaces.${rail.workspace}`);
  return (
    <SideNav
      label={t("nav:primary")}
      className="min-h-full"
      header={
        <SideNavHeader
          logo={<Logo />}
          subtitle={me.clinic.name}
          badge={<Badge variant="secondary">{role}</Badge>}
        />
      }
      footer={
        <SideNavFooter>
          <UserBlock asChild name={me.user.fullName} subtitle={t("nav:myProfileRole", { role })}>
            <NavLink to={PROFILE_PATH} onClick={onNavigate}>
              <Icon name="chevron_right" size="md" className="text-on-surface-variant" />
            </NavLink>
          </UserBlock>
          <Button
            variant="ghost"
            leadingIcon="logout"
            className="w-full justify-start gap-gutter-md px-gutter-md"
            onClick={() => void logout()}
          >
            {t("profile:signOut")}
          </Button>
        </SideNavFooter>
      }
    >
      {rail.sections.map((section) => (
        <div key={section.key} className="flex flex-col gap-0.5">
          <p className="px-gutter-md pt-gutter-lg pb-1.5 text-eyebrow text-on-surface-variant uppercase">
            {t(`nav:sections.${section.key}`)}
          </p>
          {section.items.map((item) => (
            <SideNavItem
              key={item.label}
              asChild
              icon={item.icon}
              // Zero is not worth a badge.
              count={countOf(item.label) || undefined}
            >
              {item.also?.some((path) => matchPath({ path, end: false }, pathname)) ? (
                <Link to={item.path} aria-current="page" onClick={onNavigate}>
                  {t(`nav:items.${item.label}`)}
                </Link>
              ) : (
                <NavLink to={item.path} end={item.path === "/setup"} onClick={onNavigate}>
                  {t(`nav:items.${item.label}`)}
                </NavLink>
              )}
            </SideNavItem>
          ))}
        </div>
      ))}
    </SideNav>
  );
}
