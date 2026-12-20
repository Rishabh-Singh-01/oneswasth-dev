import { type ComponentProps, type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { FieldShell } from "./ui/field";
import { Icon } from "./ui/icon";
import { Input } from "./ui/input";

type Props = Omit<ComponentProps<"input">, "id" | "type" | "size"> & {
  size?: "md" | "lg" | undefined;
  /** Icon shown inside the field before the value. */
  leading?: ReactNode;
  label: string;
  helper?: string | undefined;
  error?: string | undefined;
};

/** A password input with a show/hide toggle; label, helper and error are wired for assistive tech. */
export function PasswordField({ label, helper, error, size, className, ...props }: Props) {
  const { t } = useTranslation("auth");
  const [visible, setVisible] = useState(false);
  return (
    <FieldShell label={label} helper={helper} error={error} size={size} className={className}>
      {(a11y) => (
        <Input
          {...a11y}
          size={size}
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
