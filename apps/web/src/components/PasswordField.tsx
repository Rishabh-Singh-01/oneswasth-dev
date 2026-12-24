import { type ComponentProps, type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { FieldShell } from "./ui/field";
import { Icon } from "./ui/icon";
import { Input } from "./ui/input";

type Props = Omit<ComponentProps<"input">, "id" | "size" | "type"> & {
  /** Icon shown inside the field before the value. */
  leading?: ReactNode;
  label: string;
  helper?: string | undefined;
  error?: string | undefined;
  labelAction?: ReactNode;
};

/** A password input with a show/hide toggle; label, helper and error are wired for assistive tech. */
export function PasswordField({ label, helper, error, labelAction, className, ...props }: Props) {
  const { t } = useTranslation("auth");
  const [visible, setVisible] = useState(false);
  return (
    <FieldShell
      label={label}
      helper={helper}
      error={error}
      labelAction={labelAction}
      className={className}
    >
      {(a11y) => (
        <Input
          {...a11y}
          type={visible ? "text" : "password"}
          trailing={
            <button
              type="button"
              aria-pressed={visible}
              aria-label={t(visible ? "login.hidePassword" : "login.showPassword")}
              onClick={() => setVisible((v) => !v)}
              className="flex items-center hover:text-on-surface"
            >
              <Icon name={visible ? "visibility_off" : "visibility"} />
            </button>
          }
          {...props}
        />
      )}
    </FieldShell>
  );
}
