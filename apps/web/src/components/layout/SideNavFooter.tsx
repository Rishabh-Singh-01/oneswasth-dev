import type { ReactNode } from "react";

export function SideNavFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-gutter-md border-t border-outline-variant px-gutter-xs pt-gutter-lg">
      {children}
    </div>
  );
}
