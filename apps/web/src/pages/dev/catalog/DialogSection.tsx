import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { DialogForm } from "../../../components/DialogForm";
import { Button } from "../../../components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTrigger,
} from "../../../components/ui/dialog";
import { Field } from "../../../components/ui/field";
import { Section } from "./Section";

export function DialogSection() {
  const { t } = useTranslation("dev");
  const [asking, setAsking] = useState(false);
  const [filling, setFilling] = useState(false);
  return (
    <Section id="dialog" title={t("dialog.title")} note={t("dialog.note")}>
      <div>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="secondary">{t("dialog.open")}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader
              title={t("dialog.heading")}
              description={t("dialog.description")}
              actions={
                <Button variant="ghost" size="sm">
                  {t("dialog.openForm")}
                </Button>
              }
              closeLabel={t("dialog.close")}
            />
            <DialogBody>{t("dialog.body")}</DialogBody>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="ghost">{t("dialog.cancel")}</Button>
              </DialogClose>
              <Button>{t("dialog.confirm")}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      <div>
        <Button variant="secondary" onClick={() => setFilling(true)}>
          {t("dialog.openForm")}
        </Button>
        <Dialog open={filling} onOpenChange={setFilling}>
          <DialogContent>
            <DialogHeader title={t("dialog.heading")} closeLabel={t("dialog.close")} />
            <DialogForm
              action={{ isPending: false, error: null }}
              onSubmit={() => setFilling(false)}
              onCancel={() => setFilling(false)}
              submitLabel={t("dialog.confirm")}
            >
              <Field label={t("workspace.room")} />
            </DialogForm>
          </DialogContent>
        </Dialog>
      </div>
      <div>
        <Button variant="secondary" onClick={() => setAsking(true)}>
          {t("dialog.openConfirm")}
        </Button>
        <ConfirmDialog
          open={asking}
          onClose={() => setAsking(false)}
          icon="warning"
          tone="warning"
          title={t("dialog.confirmHeading")}
          confirmLabel={t("dialog.confirmAction")}
          destructive
          action={{ isPending: false, error: null }}
          onConfirm={() => setAsking(false)}
        >
          <p className="text-body-md">{t("dialog.confirmDescription")}</p>
        </ConfirmDialog>
      </div>
    </Section>
  );
}
