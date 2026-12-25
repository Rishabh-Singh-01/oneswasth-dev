import * as MenuPrimitive from "@radix-ui/react-dropdown-menu";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Icon } from "./icon";
import type { IconName } from "./icon-names";

/** The less usual actions of a row, behind one button. `trigger` is that button. */
export function Menu({ trigger, children }: { trigger: ReactNode; children: ReactNode }) {
  return (
    // Not modal: an item may open a dialog, which then takes the focus and the page lock itself.
    <MenuPrimitive.Root modal={false}>
      <MenuPrimitive.Trigger asChild>{trigger}</MenuPrimitive.Trigger>
      <MenuPrimitive.Portal>
        <MenuPrimitive.Content
          align="end"
          sideOffset={4}
          collisionPadding={8}
          className="z-40 min-w-48 rounded-lg border border-outline-variant bg-surface-container-lowest p-gutter-xs shadow-float"
        >
          {children}
        </MenuPrimitive.Content>
      </MenuPrimitive.Portal>
    </MenuPrimitive.Root>
  );
}

type MenuItemProps = Omit<ComponentProps<typeof MenuPrimitive.Item>, "asChild"> & {
  icon?: IconName;
  /** The action takes something away. */
  danger?: boolean;
};

export function MenuItem({ icon, danger = false, className, children, ...props }: MenuItemProps) {
  return (
    <MenuPrimitive.Item
      className={cn(
        "flex cursor-pointer select-none items-center gap-gutter-sm rounded-md px-gutter-md py-gutter-sm font-label text-label-lg outline-none data-disabled:pointer-events-none data-disabled:opacity-50",
        danger
          ? "text-error data-highlighted:bg-error-container"
          : "text-on-surface data-highlighted:bg-surface-container-low",
        className,
      )}
      {...props}
    >
      {icon ? (
        <Icon name={icon} size="md" className={danger ? "" : "text-on-surface-variant"} />
      ) : null}
      {children}
    </MenuPrimitive.Item>
  );
}
