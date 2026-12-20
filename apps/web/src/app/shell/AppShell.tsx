import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Outlet, useLocation } from "react-router";
import { FullPageSpinner } from "../../components/FullPageSpinner";
import { Logo } from "../../components/Logo";
import { Button } from "../../components/ui/button";
import { Icon } from "../../components/ui/icon";
import { useMe } from "../../features/auth";
import { LeftRail } from "./LeftRail";
import { navFor } from "./nav";

/**
 * The signed-in frame. From 1024px up the rail is fixed on the left; below that it becomes a top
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
  const nav = navFor(me.data.roles);
  return (
    <div className="flex min-h-screen flex-col bg-surface lg:flex-row">
      <aside className="hidden w-60 shrink-0 border-r border-outline-variant bg-surface-container-low lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto">
          <LeftRail me={me.data} nav={nav} />
        </div>
      </aside>

      <header className="flex items-center justify-between border-b border-outline-variant bg-surface-container-lowest px-gutter-lg py-gutter-md lg:hidden">
        <Logo />
        <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
          <DialogPrimitive.Trigger asChild>
            <Button variant="ghost" size="icon" aria-label={t("menu")}>
              <Icon name="menu" />
            </Button>
          </DialogPrimitive.Trigger>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="dialog-overlay fixed inset-0 bg-inverse-surface/40" />
            <DialogPrimitive.Content className="fixed inset-y-0 left-0 w-60 overflow-y-auto bg-surface-container-low shadow-[0_8px_24px_rgb(25_27_33/0.12)]">
              <DialogPrimitive.Title className="sr-only">{t("primary")}</DialogPrimitive.Title>
              <DialogPrimitive.Description className="sr-only">
                {me.data.clinic.name}
              </DialogPrimitive.Description>
              <DialogPrimitive.Close asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("close")}
                  className="absolute top-gutter-sm right-gutter-sm"
                >
                  <Icon name="close" />
                </Button>
              </DialogPrimitive.Close>
              <LeftRail me={me.data} nav={nav} onNavigate={() => setOpen(false)} />
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      </header>

      <main className="min-w-0 flex-1 p-page-margin">
        <Outlet />
      </main>
    </div>
  );
}
