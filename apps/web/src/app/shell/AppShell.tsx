import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Outlet, useLocation } from "react-router";
import { FullPageSpinner } from "../../components/FullPageSpinner";
import { Logo } from "../../components/Logo";
import { Toaster } from "../../components/Toaster";
import { IconButton } from "../../components/ui/icon-button";
import { isSetupMode, useMe } from "../../features/auth";
import { LeftRail } from "./LeftRail";
import { LiveUpdates } from "./LiveUpdates";
import { railFor } from "./nav";

/**
 * The signed-in frame. From 1024px up the 256px navy rail is fixed on the left; below that it becomes a
 * dark top bar with a menu button that opens the rail off-canvas (the full tablet pass is P9).
 */
export function AppShell() {
  const { t } = useTranslation("nav");
  const me = useMe();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: FE-EFFECT-1 — close the drawer whenever the route changes
  useEffect(() => setOpen(false), [pathname]);

  if (!me.data) {
    return <FullPageSpinner />;
  }
  const setupOnly = isSetupMode(me.data);
  const rail = railFor(me.data.roles, pathname, { setupOnly });
  return (
    <div className="flex min-h-screen flex-col bg-surface lg:flex-row">
      {/* An inactive clinic has no queue. */}
      {setupOnly ? null : <LiveUpdates clinicId={me.data.clinic.id} />}
      <aside className="hidden shrink-0 lg:block">
        <div className="plane-dark sticky top-0 h-screen overflow-y-auto">
          <LeftRail me={me.data} rail={rail} />
        </div>
      </aside>

      <div className="plane-dark flex h-13 items-center gap-gutter-md px-gutter-lg lg:hidden">
        <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
          <DialogPrimitive.Trigger asChild>
            <IconButton icon="menu" label={t("menu")} />
          </DialogPrimitive.Trigger>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="dialog-overlay fixed inset-0 z-50 bg-inverse-surface/60" />
            <DialogPrimitive.Content className="plane-dark fixed inset-y-0 left-0 z-50 w-rail overflow-y-auto shadow-float">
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
              <LeftRail me={me.data} rail={rail} onNavigate={() => setOpen(false)} />
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
        <Logo />
      </div>

      <main className="flex min-w-0 flex-1 flex-col">
        <Outlet />
      </main>
      <Toaster />
    </div>
  );
}
