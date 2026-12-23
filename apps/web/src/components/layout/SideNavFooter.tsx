import type { ReactNode } from "react";

/** The foot of the rail: the user block and Sign out, under a hairline. */
export function SideNavFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-gutter-xs border-t border-outline-variant pt-gutter-md">
      {children}
    </div>
  );
}
