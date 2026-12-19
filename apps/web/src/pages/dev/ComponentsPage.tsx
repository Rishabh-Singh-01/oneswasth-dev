import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "../../components/ui/alert";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "../../components/ui/dialog";
import { Field } from "../../components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../../components/ui/table";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-gutter-md">
      <h2 className="font-headline text-headline-md">{title}</h2>
      {children}
    </section>
  );
}

/** Sticker sheet of every base component. Only routed in dev or when VITE_SHOW_DEV_ROUTES is set. */
export function ComponentsPage() {
  const { t } = useTranslation();
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-section p-page-margin">
      <h1 className="font-headline text-headline-lg">{t("dev.title")}</h1>

      <Section title={t("dev.buttons")}>
        <div className="flex flex-wrap items-center gap-gutter-md">
          <Button>{t("dev.primary")}</Button>
          <Button variant="secondary">{t("dev.secondary")}</Button>
          <Button variant="ghost">{t("dev.ghost")}</Button>
          <Button variant="destructive">{t("dev.destructive")}</Button>
          <Button leadingIcon="refresh">{t("dev.withIcon")}</Button>
          <Button size="sm">{t("dev.primary")}</Button>
          <Button
            size="icon"
            variant="secondary"
            leadingIcon="add"
            aria-label={t("dev.withIcon")}
          />
        </div>
      </Section>

      <Section title={t("dev.badges")}>
        <div className="flex flex-wrap items-center gap-gutter-md">
          <Badge variant="warning" dot>
            {t("dev.waiting")}
          </Badge>
          <Badge variant="info" dot>
            {t("dev.consulting")}
          </Badge>
          <Badge variant="success" dot>
            {t("dev.completed")}
          </Badge>
          <Badge variant="error">{t("dev.cancelled")}</Badge>
          <Badge variant="neutral">{t("dev.available")}</Badge>
          <Badge variant="info" numeric>
            {t("dev.sampleCount")}
          </Badge>
        </div>
      </Section>

      <Section title={t("dev.alerts")}>
        <Alert variant="info">{t("dev.alertInfo")}</Alert>
        <Alert variant="success">{t("dev.alertSuccess")}</Alert>
        <Alert variant="warning">{t("dev.alertWarning")}</Alert>
        <Alert
          variant="error"
          action={
            <Button size="sm" variant="secondary">
              {t("dev.refresh")}
            </Button>
          }
        >
          {t("dev.alertError")}
        </Alert>
      </Section>

      <Section title={t("dev.inputs")}>
        <Field label={t("dev.fieldLabel")} helper={t("dev.fieldHelper")} />
        <Field label={t("dev.fieldLabel")} error={t("dev.fieldError")} defaultValue="98765" />
      </Section>

      <Section title={t("dev.card")}>
        <Card>
          <CardHeader>
            <CardTitle>{t("dev.card")}</CardTitle>
          </CardHeader>
          <CardContent>{t("dev.cardBody")}</CardContent>
        </Card>
      </Section>

      <Section title={t("dev.table")}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("dev.colToken")}</TableHead>
              <TableHead>{t("dev.colPatient")}</TableHead>
              <TableHead>{t("dev.colStatus")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="font-mono text-mono-sm tabular">
                {t("dev.sampleTokenA")}
              </TableCell>
              <TableCell>{t("dev.samplePatientA")}</TableCell>
              <TableCell>
                <Badge variant="info" dot>
                  {t("dev.consulting")}
                </Badge>
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="font-mono text-mono-sm tabular">
                {t("dev.sampleTokenB")}
              </TableCell>
              <TableCell>{t("dev.samplePatientB")}</TableCell>
              <TableCell>
                <Badge variant="warning" dot>
                  {t("dev.waiting")}
                </Badge>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </Section>

      <Section title={t("dev.dialog")}>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="secondary">{t("dev.openDialog")}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>{t("dev.dialogTitle")}</DialogTitle>
            <DialogDescription>{t("dev.dialogBody")}</DialogDescription>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="ghost">{t("dev.cancel")}</Button>
              </DialogClose>
              <Button>{t("dev.confirm")}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Section>
    </main>
  );
}
