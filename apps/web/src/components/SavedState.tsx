import { type ReactNode, useEffect, useState } from "react";
import { Icon } from "./ui/icon";

/** How long a command bar says that something was saved. */
export const SAVED_MS = 2500;

/** What a command bar shows right after a save. Put it in a `role="status"` element. */
export function SavedState({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-body-sm text-on-success-container">
      <Icon name="check_circle" size="sm" className="text-success" />
      {children}
    </span>
  );
}

/** A message that goes away by itself. Setting it again starts the time again. */
export function useSavedMessage() {
  const [saved, setSaved] = useState<{ message: string }>();
  useEffect(() => {
    if (!saved) {
      return;
    }
    const timer = setTimeout(() => setSaved(undefined), SAVED_MS);
    return () => clearTimeout(timer);
  }, [saved]);
  return [saved?.message, (message: string) => setSaved({ message })] as const;
}
