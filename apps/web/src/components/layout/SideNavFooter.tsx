import type { ReactNode } from "react";

/** The foot of the rail: the user block and, in setup, Sign out; stacked under a hairline. */
export function SideNavFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-gutter-md border-t border-outline-variant pt-gutter-lg">
      {children}
    </div>
  );
}
