import type { Document } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { IconButton } from "../../../components/ui/icon-button";
import { Menu, MenuItem } from "../../../components/ui/menu";
import type { DocumentActions } from "../use-document-actions";
import { useDocumentText } from "../use-document-text";
import type { OpenDocumentDialog } from "./WithDocumentDialogs";

/** The less usual actions on a document. */
export function DocumentMenu({
  document,
  actions,
  canCorrect,
  open,
}: {
  document: Document;
  actions: DocumentActions;
  /** The visits to choose from are loaded. */
  canCorrect: boolean;
  open: OpenDocumentDialog;
}) {
  const { t } = useTranslation("documents");
  const text = useDocumentText();
  return (
    <Menu
      trigger={
        <IconButton
          icon="more_horiz"
          size="sm"
          disabled={actions.offline}
          label={text.named(t("actions.more"), document)}
        />
      }
    >
      <MenuItem icon="download" onSelect={() => actions.download(document)}>
        {t("actions.download")}
      </MenuItem>
      <MenuItem icon="edit" disabled={!canCorrect} onSelect={() => open("correct", document)}>
        {t("actions.correct")}
      </MenuItem>
      <MenuItem icon="swap_horiz" onSelect={() => open("replace", document)}>
        {t("actions.replace")}
      </MenuItem>
      <MenuItem icon="block" danger onSelect={() => open("error", document)}>
        {t("actions.markError")}
      </MenuItem>
    </Menu>
  );
}
