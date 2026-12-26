import { type Document, type DocumentType, formatVisitNumber } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { IdChip } from "../../../components/ui/id-chip";
import { useClinicTime } from "../../auth";
import type { DocumentActions } from "../use-document-actions";
import { useDocumentText } from "../use-document-text";
import { DocumentMenu } from "./DocumentMenu";
import { DocumentTile } from "./DocumentTile";
import type { OpenDocumentDialog } from "./WithDocumentDialogs";

const TONE = {
  prescription: "info",
  medical_report: "success",
  other: "neutral",
} as const satisfies Record<DocumentType, string>;

function ErrorLine({ error }: { error: NonNullable<Document["error"]> }) {
  const { t } = useTranslation("documents");
  const { date } = useClinicTime();
  return (
    <p className="mt-gutter-xs wrap-break-word text-body-sm text-error">
      {t("row.error", { name: error.by, date: date(error.at), reason: error.reason })}
    </p>
  );
}

/** One document on the patient's profile. */
export function DocumentRow({
  document,
  actions,
  canCorrect,
  open,
}: {
  document: Document;
  actions: DocumentActions;
  canCorrect: boolean;
  open: OpenDocumentDialog;
}) {
  const { t } = useTranslation("documents");
  const text = useDocumentText();
  const { type, visit, error, file } = document;
  const uploaded = { uploadedAt: document.uploadedAt, uploadedBy: file.uploadedBy };
  return (
    <li className="flex flex-wrap items-center gap-gutter-lg px-gutter-xl py-gutter-lg">
      <DocumentTile type={type} />
      <div className="min-w-60 flex-1">
        <p className="flex flex-wrap items-center gap-gutter-sm">
          <span className="wrap-break-word font-title text-title-sm">{text.title(document)}</span>
          <Badge variant={TONE[type]}>{t(`type.${type}`)}</Badge>
          {visit ? (
            <Link to={`/visits/${visit.id}`}>
              <IdChip>{formatVisitNumber(visit.visitNumber)}</IdChip>
            </Link>
          ) : (
            <Badge variant="outline">{t("row.notLinked")}</Badge>
          )}
        </p>
        <p className="mt-gutter-xs text-body-sm text-on-surface-variant tabular">
          {`${text.dated(document)} · ${text.uploaded(uploaded)}`}
        </p>
        {error ? <ErrorLine error={error} /> : null}
      </div>
      <div className="ml-auto flex items-center gap-gutter-xs">
        {error ? (
          <Button
            variant="secondary"
            size="xs"
            leadingIcon="history"
            disabled={actions.offline || actions.busy}
            aria-label={text.named(t("actions.restore"), document)}
            onClick={() => actions.restore(document)}
          >
            {t("actions.restore")}
          </Button>
        ) : (
          <>
            <Button
              variant="ghost"
              size="sm"
              leadingIcon="visibility"
              aria-label={text.named(t("actions.preview"), document)}
              onClick={() => open("preview", document)}
            >
              {t("actions.preview")}
            </Button>
            <DocumentMenu
              document={document}
              actions={actions}
              canCorrect={canCorrect}
              open={open}
            />
          </>
        )}
      </div>
    </li>
  );
}
