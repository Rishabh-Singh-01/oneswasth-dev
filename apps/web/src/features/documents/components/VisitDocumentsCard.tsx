import type { Document } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { LoadMore } from "../../../components/LoadMore";
import { QueryState } from "../../../components/QueryState";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { EmptyState } from "../../../components/ui/empty-state";
import { usePatientDocuments } from "../api";
import type { DocumentOptions } from "../document-form";
import { useDocumentText } from "../use-document-text";
import { DocumentMenu } from "./DocumentMenu";
import { DocumentTile } from "./DocumentTile";
import { UploadDocumentButton } from "./UploadDocumentButton";
import type { UploadPatient } from "./UploadDocumentDialog";
import { type OpenDocumentDialog, WithDocumentDialogs } from "./WithDocumentDialogs";

const TEXTS = {
  prescription: {
    title: "visit.prescriptions",
    help: "visit.prescriptionsHelp",
    none: "visit.noPrescriptions",
    icon: "prescriptions",
  },
  medical_report: {
    title: "visit.reports",
    help: "visit.reportsHelp",
    none: "visit.noReports",
    icon: "lab_profile",
  },
} as const;
type Kind = keyof typeof TEXTS;

/** Any other document of the visit is listed with the reports: nobody would see it otherwise. */
const kindOf = (d: Document): Kind =>
  d.type === "prescription" ? "prescription" : "medical_report";

function Facts({ document, open }: { document: Document; open: OpenDocumentDialog }) {
  const { t } = useTranslation("documents");
  const text = useDocumentText();
  return (
    <>
      <DocumentTile type={document.type} small />
      <div className="min-w-0 flex-1">
        <p className="wrap-break-word font-title text-title-sm">{text.title(document)}</p>
        <p className="text-body-sm text-on-surface-variant tabular">{`${text.dated(document)} · ${document.file.uploadedBy}`}</p>
        {document.type === "other" ? <Badge>{t("type.other")}</Badge> : null}
      </div>
      <Button
        variant="ghost"
        size="xs"
        aria-label={text.named(t("actions.preview"), document)}
        onClick={() => open("preview", document)}
      >
        {t("actions.preview")}
      </Button>
    </>
  );
}

/** The prescriptions, or the reports, of one visit. */
export function VisitDocumentsCard({
  kind,
  patient,
  visitId,
  canAdd,
  options,
}: {
  kind: Kind;
  patient: UploadPatient;
  visitId: string;
  canAdd: boolean;
  options: DocumentOptions | undefined;
}) {
  const { t } = useTranslation("documents");
  const query = usePatientDocuments(patient.id, { visitId });
  const documents = (query.data?.pages.flatMap((p) => p.items) ?? []).filter(
    (d) => kindOf(d) === kind,
  );
  const texts = TEXTS[kind];
  const add = (
    <UploadDocumentButton
      variant="ghost"
      leadingIcon="add"
      aria-label={t(`addFor.${kind}`)}
      patient={patient}
      start={{ visitId, type: kind }}
      options={options}
    >
      {t("add")}
    </UploadDocumentButton>
  );
  return (
    <Card>
      <CardHeader actions={canAdd ? add : undefined}>
        <CardTitle>{t(texts.title)}</CardTitle>
        <CardDescription>{t(texts.help)}</CardDescription>
      </CardHeader>
      <QueryState query={query} keepData>
        {() =>
          documents.length === 0 ? (
            <EmptyState icon={texts.icon} body={t(texts.none)} />
          ) : (
            <WithDocumentDialogs documents={documents} options={options}>
              {(open, actions) => (
                <ul className="divide-y divide-outline-variant">
                  {documents.map((d) => (
                    <li
                      key={d.id}
                      className="flex items-center gap-gutter-md px-gutter-xl py-gutter-lg"
                    >
                      <Facts document={d} open={open} />
                      <DocumentMenu
                        document={d}
                        actions={actions}
                        canCorrect={options !== undefined}
                        open={open}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </WithDocumentDialogs>
          )
        }
      </QueryState>
      <LoadMore query={query} />
    </Card>
  );
}
