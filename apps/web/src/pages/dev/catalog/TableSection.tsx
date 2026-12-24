import { useTranslation } from "react-i18next";
import { LoadMore } from "../../../components/LoadMore";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card } from "../../../components/ui/card";
import { EmptyState } from "../../../components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TablePagination,
  TableRow,
} from "../../../components/ui/table";
import { Sample, Section } from "./Section";

const ROWS = [
  ["A-01", "Asha Verma", "info", "consulting"],
  ["A-02", "Ravi Kumar", "warning", "waiting"],
] as const;

export function TableSection() {
  const { t } = useTranslation("dev");
  const head = (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>{t("table.token")}</TableHead>
        <TableHead>{t("table.patient")}</TableHead>
        <TableHead>{t("table.status")}</TableHead>
      </TableRow>
    </TableHeader>
  );
  return (
    <Section id="table" title={t("table.title")} note={t("table.note")}>
      <Sample label={t("table.withRows")}>
        <Card>
          <Table>
            {head}
            <TableBody>
              {ROWS.map(([token, patient, tone, status]) => (
                <TableRow key={token}>
                  <TableCell className="text-mono-sm tabular">{token}</TableCell>
                  <TableCell>{patient}</TableCell>
                  <TableCell>
                    <Badge variant={tone} dot>
                      {t(`table.${status}`)}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <TablePagination summary={t("table.showing")}>
            <Button size="sm" variant="secondary" disabled>
              {t("table.previous")}
            </Button>
            <Button size="sm" variant="secondary">
              {t("table.next")}
            </Button>
          </TablePagination>
        </Card>
      </Sample>
      <Sample label={t("table.loadMore")}>
        <Card>
          <LoadMore
            query={{ hasNextPage: true, isFetchingNextPage: false, fetchNextPage: () => undefined }}
            summary={t("table.showing")}
          />
        </Card>
      </Sample>
      <Sample label={t("table.empty")}>
        <Card>
          <Table>
            {head}
            <TableBody>
              <TableEmpty colSpan={3}>
                <EmptyState
                  icon="person_search"
                  title={t("table.emptyTitle")}
                  body={t("table.emptyBody")}
                />
              </TableEmpty>
            </TableBody>
          </Table>
        </Card>
      </Sample>
    </Section>
  );
}
