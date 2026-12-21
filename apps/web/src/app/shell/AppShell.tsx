import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Outlet, useLocation } from "react-router";
import { FullPageSpinner } from "../../components/FullPageSpinner";
import { Logo } from "../../components/Logo";
import { IconButton } from "../../components/ui/icon-button";
import { isSetupMode, useMe } from "../../features/auth";
import { LeftRail } from "./LeftRail";
import { navFor, PROFILE_PATH, setupAccountNav } from "./nav";

/**
 * The signed-in frame. From 1024px up the 256px rail is fixed on the left; below that it becomes a top
 * bar with a menu button that opens the rail off-canvas (the full tablet pass is P9).
 */
export function AppShell() {
  const { t } = useTranslation("nav");
  const me = useMe();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: close the drawer whenever the route changes
  useEffect(() => setOpen(false), [pathname]);

  if (!me.data) {
    return <FullPageSpinner />;
  }
  const setupMode = isSetupMode(me.data);
  // While setting up, My Profile gets the reduced rail (Back to Setup, My Profile) from the design.
  const nav =
    setupMode && pathname === PROFILE_PATH
      ? setupAccountNav()
      : navFor(me.data.roles, { setupOnly: setupMode });
  return (
    <div className="flex min-h-screen flex-col bg-surface lg:flex-row">
      <aside className="hidden shrink-0 lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto">
          <LeftRail me={me.data} nav={nav} setup={setupMode} />
        </div>
      </aside>

      <header className="flex items-center justify-between border-b border-outline-variant bg-surface-container-lowest px-gutter-lg py-gutter-md lg:hidden">
        <Logo />
        <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
          <DialogPrimitive.Trigger asChild>
            <IconButton icon="menu" label={t("menu")} />
          </DialogPrimitive.Trigger>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="dialog-overlay fixed inset-0 z-50 bg-inverse-surface/60" />
            <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 w-rail overflow-y-auto bg-surface-container-lowest shadow-lg">
              <DialogPrimitive.Title className="sr-only">{t("primary")}</DialogPrimitive.Title>
              <DialogPrimitive.Description className="sr-only">
                {me.data.clinic.name}
              </DialogPrimitive.Description>
              <DialogPrimitive.Close asChild>
                <IconButton
                  icon="close"
                  label={t("close")}
                  className="absolute top-gutter-sm right-gutter-sm"
                />
              </DialogPrimitive.Close>
              <LeftRail
                me={me.data}
                nav={nav}
                setup={setupMode}
                onNavigate={() => setOpen(false)}
              />
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      </header>

      <main className="flex min-w-0 flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  );
}
