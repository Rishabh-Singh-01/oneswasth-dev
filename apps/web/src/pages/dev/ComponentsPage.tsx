import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Alert } from "../../components/ui/alert";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../../components/ui/card";
import { CountBadge } from "../../components/ui/count-badge";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTrigger,
} from "../../components/ui/dialog";
import { Field } from "../../components/ui/field";
import { IconButton } from "../../components/ui/icon-button";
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
  const { t } = useTranslation("dev");
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-section p-page-margin">
      <h1 className="font-headline text-headline-lg">{t("title")}</h1>

      <Section title={t("buttons")}>
        <div className="flex flex-wrap items-center gap-gutter-md">
          <Button>{t("primary")}</Button>
          <Button variant="secondary">{t("secondary")}</Button>
          <Button variant="ghost">{t("ghost")}</Button>
          <Button variant="destructive">{t("destructive")}</Button>
          <Button leadingIcon="refresh">{t("withIcon")}</Button>
          <Button size="sm">{t("primary")}</Button>
          <IconButton variant="secondary" icon="add" label={t("withIcon")} />
        </div>
      </Section>

      <Section title={t("badges")}>
        <div className="flex flex-wrap items-center gap-gutter-md">
          <Badge variant="warning" dot>
            {t("waiting")}
          </Badge>
          <Badge variant="info" dot>
            {t("consulting")}
          </Badge>
          <Badge variant="success" dot>
            {t("completed")}
          </Badge>
          <Badge variant="error">{t("cancelled")}</Badge>
          <Badge variant="neutral">{t("available")}</Badge>
          <CountBadge count={Number(t("sampleCount"))} />
        </div>
      </Section>

      <Section title={t("alerts")}>
        <Alert variant="info">{t("alertInfo")}</Alert>
        <Alert variant="success">{t("alertSuccess")}</Alert>
        <Alert variant="warning">{t("alertWarning")}</Alert>
        <Alert
          variant="error"
          action={
            <Button size="sm" variant="secondary">
              {t("refresh")}
            </Button>
          }
        >
          {t("alertError")}
        </Alert>
      </Section>

      <Section title={t("inputs")}>
        <Field label={t("fieldLabel")} helper={t("fieldHelper")} />
        <Field label={t("fieldLabel")} error={t("fieldError")} defaultValue="98765" />
      </Section>

      <Section title={t("card")}>
        <Card>
          <CardHeader>
            <CardTitle>{t("card")}</CardTitle>
          </CardHeader>
          <CardBody>{t("cardBody")}</CardBody>
        </Card>
      </Section>

      <Section title={t("table")}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("colToken")}</TableHead>
              <TableHead>{t("colPatient")}</TableHead>
              <TableHead>{t("colStatus")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="font-mono text-mono-sm tabular">{t("sampleTokenA")}</TableCell>
              <TableCell>{t("samplePatientA")}</TableCell>
              <TableCell>
                <Badge variant="info" dot>
                  {t("consulting")}
                </Badge>
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="font-mono text-mono-sm tabular">{t("sampleTokenB")}</TableCell>
              <TableCell>{t("samplePatientB")}</TableCell>
              <TableCell>
                <Badge variant="warning" dot>
                  {t("waiting")}
                </Badge>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </Section>

      <Section title={t("dialog")}>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="secondary">{t("openDialog")}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader
              title={t("dialogTitle")}
              description={t("dialogBody")}
              closeLabel={t("close")}
            />
            <DialogBody>{t("dialogBody")}</DialogBody>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="ghost">{t("cancel")}</Button>
              </DialogClose>
              <Button>{t("confirm")}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Section>
    </main>
  );
}
