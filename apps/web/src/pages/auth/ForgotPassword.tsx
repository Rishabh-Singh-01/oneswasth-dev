import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui/button";

/** "Forgot password?" link button that reveals how to get a reset (there is no self-service reset). */
export function ForgotPassword() {
  const { t } = useTranslation("auth");
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col items-start gap-gutter-sm">
      <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {t("login.forgotLabel")}
      </Button>
      {open ? (
        <p className="rounded-lg border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm text-body-sm text-on-surface-variant">
          {t("login.forgotHelp")}
        </p>
      ) : null}
    </div>
  );
}
