import { useTranslation } from "react-i18next";
import { config } from "../config";
import { Button } from "./ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from "./ui/dialog";

type SupportDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle: string;
  /** What to tell OneSwasth support. */
  children: React.ReactNode;
  /** The button that closes the dialog. */
  doneLabel: string;
};

const { email, phone } = config.support;

/**
 * "Contact OneSwasth support": accounts are created and clinics activated by OneSwasth, so some
 * actions end here. Shows how to reach them (the phone and email are deployment settings).
 */
export function SupportDialog({
  open,
  onOpenChange,
  title,
  subtitle,
  children,
  doneLabel,
}: SupportDialogProps) {
  const { t } = useTranslation("common");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader
          icon="support_agent"
          title={title}
          description={subtitle}
          closeLabel={t("close")}
        />
        <DialogBody className="flex flex-col gap-gutter-lg">
          <p className="text-body-md">{children}</p>
          {phone || email ? (
            <dl className="flex flex-col gap-gutter-sm rounded-lg border border-outline-variant bg-surface-container-low p-gutter-md">
              {phone ? (
                <div className="flex items-center justify-between gap-gutter-md">
                  <dt className="text-body-sm text-on-surface-variant">{t("support.phone")}</dt>
                  <dd>
                    <a
                      className="font-mono text-mono-sm tabular hover:underline"
                      href={`tel:${phone}`}
                    >
                      {phone}
                    </a>
                  </dd>
                </div>
              ) : null}
              {email ? (
                <div className="flex items-center justify-between gap-gutter-md">
                  <dt className="text-body-sm text-on-surface-variant">{t("support.email")}</dt>
                  <dd>
                    <a className="font-mono text-mono-sm hover:underline" href={`mailto:${email}`}>
                      {email}
                    </a>
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>{doneLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
