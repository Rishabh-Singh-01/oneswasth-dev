import { useTranslation } from "react-i18next";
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
import { Section } from "./Section";

export function DialogSection() {
  const { t } = useTranslation("dev");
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
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="secondary">{t("dialog.openConfirm")}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader
              icon="warning"
              tone="warning"
              title={t("dialog.confirmHeading")}
              description={t("dialog.confirmDescription")}
              closeLabel={t("dialog.close")}
            />
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="secondary">{t("dialog.cancel")}</Button>
              </DialogClose>
              <Button variant="destructive">{t("dialog.confirmAction")}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </Section>
  );
}
