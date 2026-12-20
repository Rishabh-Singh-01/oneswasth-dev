import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
} from "../../../components/ui/dialog";
import { config } from "../../../config";

const { email, phone } = config.support;

/** Staff accounts are created by OneSwasth support (the CLI), so "Add" explains and shows how to reach them. */
export function ContactSupportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["staff", "common"]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader title={t("staff:contactSupport.title")} closeLabel={t("common:close")} />
        <DialogBody className="flex flex-col gap-gutter-md">
          <p className="text-body-md">{t("staff:contactSupport.body")}</p>
          {email ? (
            <a className="text-label-lg text-primary hover:underline" href={`mailto:${email}`}>
              {email}
            </a>
          ) : null}
          {phone ? (
            <a className="text-label-lg text-primary hover:underline" href={`tel:${phone}`}>
              {phone}
            </a>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t("common:close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
