import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LoadMore } from "../../../components/LoadMore";
import { QueryState } from "../../../components/QueryState";
import { Button } from "../../../components/ui/button";
import { CardFooter } from "../../../components/ui/card";
import { usePatientDocuments } from "../api";
import { DocumentRow } from "./DocumentRow";
import { WithDocumentDialogs } from "./WithDocumentDialogs";

/** The entries made in error: out of the way, but never gone. */
export function DocumentErrors({ patientId, count }: { patientId: string; count: number }) {
  const { t } = useTranslation("documents");
  const [isOpen, setIsOpen] = useState(false);
  const query = usePatientDocuments(patientId, { errors: "only" }, isOpen);
  const documents = query.data?.pages.flatMap((p) => p.items) ?? [];
  if (count === 0) {
    return null;
  }
  return (
    <>
      <CardFooter className="justify-start">
        <Button
          variant="ghost"
          size="sm"
          leadingIcon={isOpen ? "visibility_off" : "visibility"}
          aria-expanded={isOpen}
          onClick={() => setIsOpen((o) => !o)}
        >
          {isOpen ? t("errors.hide") : t("errors.show", { count })}
        </Button>
      </CardFooter>
      {isOpen ? (
        <QueryState query={query} keepData>
          {() => (
            <WithDocumentDialogs documents={documents} options={undefined}>
              {(open, actions) => (
                <ul className="divide-y divide-outline-variant">
                  {documents.map((d) => (
                    <DocumentRow
                      key={d.id}
                      document={d}
                      actions={actions}
                      canCorrect={false}
                      open={open}
                    />
                  ))}
                </ul>
              )}
            </WithDocumentDialogs>
          )}
        </QueryState>
      ) : null}
      {isOpen ? <LoadMore query={query} /> : null}
    </>
  );
}
