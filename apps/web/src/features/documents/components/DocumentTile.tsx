import type { DocumentType } from "@oneswasth/shared";
import { Icon } from "../../../components/ui/icon";
import type { IconName } from "../../../components/ui/icon-names";

const ICON = {
  prescription: "prescriptions",
  medical_report: "lab_profile",
  other: "description",
} as const satisfies Record<DocumentType, IconName>;

/** The square before a document that shows its type. */
export function DocumentTile({ type }: { type: DocumentType }) {
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-container text-primary">
      <Icon name={ICON[type]} />
    </span>
  );
}
