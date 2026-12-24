import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { QueryState } from "../../../components/QueryState";
import { Button } from "../../../components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { Icon } from "../../../components/ui/icon";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TablePagination,
  TableRow,
} from "../../../components/ui/table";
import { useOpenCorrections } from "../api";
import { usePatientText } from "../use-patient-text";
import { CorrectionActions } from "./CorrectionAlerts";

type Corrections = ReturnType<typeof useOpenCorrections>;

function CorrectionsTable({ corrections }: { corrections: NonNullable<Corrections["data"]> }) {
  const { t } = useTranslation("patients");
  const text = usePatientText();
  return (
    <Table>
      <TableHeader>
        <tr>
          <TableHead>{t("columns.patient")}</TableHead>
          <TableHead>{t("corrections.columns.correction")}</TableHead>
          <TableHead>{t("corrections.columns.suggestedBy")}</TableHead>
          <TableHead className="text-right">{t("columns.actions")}</TableHead>
        </tr>
      </TableHeader>
      <TableBody>
        {corrections.pages
          .flatMap((p) => p.items)
          .map((c) => (
            <TableRow key={c.id}>
              <TableCell>
                <Link
                  to={`/patients/${c.patientId}`}
                  className="font-semibold text-on-surface hover:text-primary"
                >
                  {c.patientName}
                </Link>
                <p className="text-body-sm text-on-surface-variant tabular">{text.number(c)}</p>
              </TableCell>
              <TableCell className="min-w-60 whitespace-pre-line break-words">{c.note}</TableCell>
              <TableCell>
                {c.suggestedBy}
                <p className="text-body-sm text-on-surface-variant tabular">
                  {text.date(c.suggestedAt)}
                </p>
              </TableCell>
              <TableCell>
                <CorrectionActions correctionId={c.id}>
                  <Button asChild size="xs" variant="ghost">
                    <Link to={`/patients/${c.patientId}/edit`}>
                      <Icon name="edit" size="sm" />
                      {t("profile.edit")}
                    </Link>
                  </Button>
                </CorrectionActions>
              </TableCell>
            </TableRow>
          ))}
      </TableBody>
    </Table>
  );
}

/** Reception's to-do list of suggested corrections. */
export function CorrectionsList() {
  const { t } = useTranslation("patients");
  const corrections = useOpenCorrections();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("corrections.listTitle")}</CardTitle>
        <CardDescription>{t("corrections.listHelp")}</CardDescription>
      </CardHeader>
      <QueryState
        query={corrections}
        isEmpty={(d) => d.pages.every((p) => p.items.length === 0)}
        empty={{
          icon: "task_alt",
          title: t("corrections.emptyTitle"),
          body: t("corrections.emptyBody"),
        }}
      >
        {(d) => <CorrectionsTable corrections={d} />}
      </QueryState>
      {corrections.hasNextPage ? (
        <TablePagination summary={null}>
          <Button
            variant="secondary"
            size="sm"
            loading={corrections.isFetchingNextPage}
            onClick={() => void corrections.fetchNextPage()}
          >
            {t("list.loadMore")}
          </Button>
        </TablePagination>
      ) : null}
    </Card>
  );
}
