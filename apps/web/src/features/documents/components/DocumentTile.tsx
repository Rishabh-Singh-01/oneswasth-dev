import type { DocumentType } from "@oneswasth/shared";
import { Icon } from "../../../components/ui/icon";
import type { IconName } from "../../../components/ui/icon-names";
import { cn } from "../../../lib/utils";

const ICON = {
  prescription: "prescriptions",
  medical_report: "lab_profile",
  other: "description",
} as const satisfies Record<DocumentType, IconName>;

/** The sheet of paper before a document that shows its type. */
export function DocumentTile({ type, small = false }: { type: DocumentType; small?: boolean }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-md border border-outline-variant bg-surface-container-low text-on-surface-variant",
        small ? "h-11 w-9" : "paper-fold h-12 w-10",
      )}
    >
      <Icon name={ICON[type]} />
    </span>
  );
}
