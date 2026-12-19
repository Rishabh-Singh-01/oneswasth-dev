import { type ComponentProps, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./ui/icon";
import { FieldShell, Input } from "./ui/input";

type Props = Omit<ComponentProps<"input">, "id" | "type"> & {
  label: string;
  helper?: string | undefined;
  error?: string | undefined;
};

/** A password input with a show/hide toggle; label, helper and error are wired for assistive tech. */
export function PasswordField({ label, helper, error, className, ...props }: Props) {
  const { t } = useTranslation("auth");
  const [visible, setVisible] = useState(false);
  return (
    <FieldShell label={label} helper={helper} error={error} className={className}>
      {(a11y) => (
        <div className="relative">
          <Input {...a11y} type={visible ? "text" : "password"} className="pr-10" {...props} />
          <button
            type="button"
            aria-pressed={visible}
            aria-label={t(visible ? "login.hidePassword" : "login.showPassword")}
            onClick={() => setVisible((v) => !v)}
            className="absolute inset-y-0 right-gutter-sm flex items-center text-on-surface-variant hover:text-on-surface"
          >
            <Icon name={visible ? "visibility_off" : "visibility"} />
          </button>
        </div>
      )}
    </FieldShell>
  );
}
