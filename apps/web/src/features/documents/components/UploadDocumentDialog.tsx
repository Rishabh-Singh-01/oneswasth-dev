import {
  DOCUMENTS_PER_UPLOAD_MAX,
  type DocumentType,
  formatPatientNumber,
} from "@oneswasth/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { DialogForm } from "../../../components/DialogForm";
import { Alert } from "../../../components/ui/alert";
import { Dialog, DialogContent, DialogHeader } from "../../../components/ui/dialog";
import { showToast } from "../../../lib/toast";
import { useUnsavedGuard } from "../../../lib/use-unsaved-guard";
import { type DocumentDraft, type DocumentOptions, isDraftValid } from "../document-form";
import { type Uploads, useUploads } from "../use-uploads";
import { DocumentDrop } from "./DocumentDrop";
import { DocumentFields } from "./DocumentFields";
import { StopUploadDialog } from "./StopUploadDialog";
import { UploadList } from "./UploadList";

export type UploadPatient = { id: string; fullName: string; patientNumber: number };
/** What is filled in when the dialog opens: nothing, unless it was opened from a visit. */
export type UploadStart = { visitId?: string; type?: DocumentType };

function useUploadForm(uploads: Uploads, start: UploadStart, today: string, onClose: () => void) {
  const { t } = useTranslation("documents");
  const [tried, setTried] = useState(false);
  const [draft, setDraft] = useState<DocumentDraft>({
    type: start.type ?? "",
    title: "",
    documentDate: "",
    visitId: start.visitId ?? "",
  });
  const isOne = uploads.uploads.length === 1;
  const submit = async () => {
    setTried(true);
    if (uploads.uploads.length === 0 || !isDraftValid(draft, today)) {
      return;
    }
    const { failed } = await uploads.run(isOne ? draft : { ...draft, title: "" });
    if (failed === 0) {
      showToast({ message: t("toast.uploaded", { count: uploads.uploads.length }) });
      onClose();
    }
  };
  return { draft, setDraft, tried, isOne, submit };
}

function UploadHeader({ patient }: { patient: UploadPatient }) {
  const { t } = useTranslation(["documents", "common"]);
  const { fullName: name, patientNumber } = patient;
  return (
    <DialogHeader
      icon="upload_file"
      title={t("documents:form.title")}
      description={t("documents:form.help", { name, number: formatPatientNumber(patientNumber) })}
      closeLabel={t("common:close")}
    />
  );
}

/** Uploads one or more files with the same type, date and visit; each becomes its own document. */
export function UploadDocumentDialog({
  patient,
  start,
  options,
  onClose,
}: {
  patient: UploadPatient;
  start: UploadStart;
  options: DocumentOptions;
  onClose: () => void;
}) {
  const { t } = useTranslation(["documents", "common"]);
  const files = useUploads(patient.id);
  const { uploads, isRunning } = files;
  const form = useUploadForm(files, start, options.today, onClose);
  const [asked, setAsked] = useState(false);
  const [tooMany, setTooMany] = useState(false);
  const blocker = useUnsavedGuard(isRunning);
  const isLeaving = blocker.state === "blocked";
  const saved = uploads.filter((u) => u.state === "saved").length;
  const failed = uploads.filter((u) => u.state === "failed").length;
  const isRetry = failed > 0 && !isRunning;
  const left = uploads.length - saved;
  const close = () => (isRunning ? setAsked(true) : onClose());
  const stop = () => {
    files.stop();
    onClose();
    blocker.proceed?.();
  };
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : close())}>
      <DialogContent className="max-w-160">
        <UploadHeader patient={patient} />
        <DialogForm
          action={{ isPending: isRunning, error: null }}
          onSubmit={() => void form.submit()}
          onCancel={close}
          cancelLabel={saved > 0 ? t("common:close") : t("common:cancel")}
          submitLabel={t(isRetry ? "documents:form.retry" : "documents:form.submit", {
            count: Math.max(1, left),
          })}
          notice={
            isRetry ? (
              <Alert variant="error" title={t("documents:partly.title", { count: failed })}>
                {saved > 0 ? t("documents:partly.saved", { count: saved }) : null}
              </Alert>
            ) : null
          }
        >
          <DocumentDrop
            multiple
            disabled={isRunning || uploads.length >= DOCUMENTS_PER_UPLOAD_MAX}
            onFiles={(chosen) => {
              setTooMany(uploads.length + chosen.length > DOCUMENTS_PER_UPLOAD_MAX);
              files.add(chosen);
            }}
            error={form.tried && uploads.length === 0 ? t("documents:drop.required") : undefined}
          />
          {tooMany ? (
            <p role="status" className="text-body-sm text-on-warning-container">
              {t("documents:drop.tooMany", { max: DOCUMENTS_PER_UPLOAD_MAX })}
            </p>
          ) : null}
          {uploads.length > 0 ? (
            <UploadList uploads={uploads} canRemove={!isRunning} onRemove={files.remove} />
          ) : null}
          <DocumentFields
            draft={form.draft}
            onChange={(next) => form.setDraft((d) => ({ ...d, ...next }))}
            options={options}
            withTitle={form.isOne}
            explainVisit={!start.visitId}
            tried={form.tried}
            disabled={isRunning}
          />
        </DialogForm>
      </DialogContent>
      <StopUploadDialog
        open={isRunning && (asked || isLeaving)}
        onKeep={() => {
          setAsked(false);
          blocker.reset?.();
        }}
        onStop={stop}
      />
    </Dialog>
  );
}
