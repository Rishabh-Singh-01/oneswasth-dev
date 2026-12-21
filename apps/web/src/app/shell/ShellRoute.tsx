import { useTranslation } from "react-i18next";
import { Navigate, useLocation } from "react-router";
import { isSetupMode, useMe } from "../../features/auth";
import { ComingSoon } from "./ComingSoon";
import { navFor } from "./nav";

/**
 * Every path other than `/profile` lands here. A path in the user's own nav shows its placeholder;
 * anything else (including `/`) goes to their home. This only hides pages: the API is the
 * authority on what a role may do.
 */
export function ShellRoute() {
  const { t } = useTranslation("nav");
  const { pathname } = useLocation();
  const me = useMe();
  if (!me.data) {
    return null;
  }
  const nav = navFor(me.data.roles, { setupOnly: isSetupMode(me.data) });
  const item = nav.items.find((i) => i.path === pathname);
  if (!item) {
    return <Navigate to={nav.home} replace />;
  }
  return <ComingSoon title={t(`items.${item.label}`)} />;
}
