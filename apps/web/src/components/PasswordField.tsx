import { type ComponentProps, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/utils";
import { Icon } from "./Icon";
import { Input } from "./ui/input";

type Props = Omit<ComponentProps<"input">, "id" | "type"> & {
  label: string;
  helper?: string | undefined;
  error?: string | undefined;
};

/** A password input with a show/hide toggle; label, helper and error are wired for assistive tech. */
export function PasswordField({ label, helper, error, className, ...props }: Props) {
  const { t } = useTranslation("auth");
  const id = useId();
  const descId = `${id}-desc`;
  const [visible, setVisible] = useState(false);
  const text = error ?? helper;
  return (
    <div className={cn("flex flex-col gap-gutter-xs", className)}>
      <label htmlFor={id} className="text-label-lg">
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          className="pr-10"
          aria-invalid={error ? true : undefined}
          aria-describedby={text ? descId : undefined}
          {...props}
        />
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
      {text ? (
        <p
          id={descId}
          className={cn("text-body-sm", error ? "text-error" : "text-on-surface-variant")}
        >
          {text}
        </p>
      ) : null}
    </div>
  );
}
