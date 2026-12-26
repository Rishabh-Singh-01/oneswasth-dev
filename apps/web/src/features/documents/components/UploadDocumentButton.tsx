import { type ComponentProps, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/button";
import { useOffline } from "../../../lib/realtime";
import type { DocumentOptions } from "../document-form";
import { UploadDocumentDialog, type UploadPatient, type UploadStart } from "./UploadDocumentDialog";

/** Opens the form for new documents of one patient. */
export function UploadDocumentButton({
  patient,
  start = {},
  options,
  children,
  ...button
}: Omit<ComponentProps<typeof Button>, "onClick" | "disabled"> & {
  patient: UploadPatient;
  start?: UploadStart;
  options: DocumentOptions | undefined;
}) {
  const { t } = useTranslation("documents");
  const offline = useOffline();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="sm"
        leadingIcon="upload_file"
        disabled={offline || !options}
        onClick={() => setOpen(true)}
        {...button}
      >
        {children ?? t("upload")}
      </Button>
      {open && options ? (
        <UploadDocumentDialog
          patient={patient}
          start={start}
          options={options}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
