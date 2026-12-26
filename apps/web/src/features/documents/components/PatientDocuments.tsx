import { useTranslation } from "react-i18next";
import { LoadMore } from "../../../components/LoadMore";
import { QueryState } from "../../../components/QueryState";
import { Card, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { usePatientDocuments } from "../api";
import type { DocumentOptions } from "../document-form";
import { DocumentErrors } from "./DocumentErrors";
import { DocumentRow } from "./DocumentRow";
import { UploadDocumentButton } from "./UploadDocumentButton";
import type { UploadPatient } from "./UploadDocumentDialog";
import { WithDocumentDialogs } from "./WithDocumentDialogs";

/** The Documents tab of a patient's profile. */
export function PatientDocuments({
  patient,
  options,
}: {
  patient: UploadPatient;
  options: DocumentOptions | undefined;
}) {
  const { t } = useTranslation("documents");
  const query = usePatientDocuments(patient.id);
  const documents = query.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Card>
      <CardHeader
        actions={<UploadDocumentButton variant="secondary" patient={patient} options={options} />}
      >
        <CardTitle>{t("patient.title")}</CardTitle>
        <CardDescription>{t("patient.help")}</CardDescription>
      </CardHeader>
      <QueryState
        query={query}
        keepData
        isEmpty={() => documents.length === 0}
        empty={{
          icon: "description",
          title: t("patient.emptyTitle"),
          body: t("patient.emptyBody"),
        }}
      >
        {() => (
          <WithDocumentDialogs documents={documents} options={options}>
            {(open, actions) => (
              <ul className="divide-y divide-outline-variant">
                {documents.map((d) => (
                  <DocumentRow
                    key={d.id}
                    document={d}
                    actions={actions}
                    canCorrect={options !== undefined}
                    open={open}
                  />
                ))}
              </ul>
            )}
          </WithDocumentDialogs>
        )}
      </QueryState>
      <LoadMore query={query} summary={t("showing", { count: documents.length })} />
      <DocumentErrors patientId={patient.id} count={query.data?.pages[0]?.errorCount ?? 0} />
    </Card>
  );
}
