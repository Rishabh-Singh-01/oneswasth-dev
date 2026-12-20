import { type ComponentProps, type ReactNode, useId } from "react";
import { cn } from "../../lib/utils";
import { Input } from "./input";

type ShellProps = {
  label: string;
  helper?: string | undefined;
  error?: string | undefined;
  /** Shows the required marker after the label. */
  required?: boolean | undefined;
  /** `lg` on auth screens, `md` (default) in the app. */
  size?: "md" | "lg" | undefined;
};

/**
 * The frame shared by every form field: label, the control, and helper/error text. `children`
 * renders the control and receives the props that wire it to the label and the text
 * (`id`, `aria-invalid`, `aria-describedby`).
 */
export function FieldShell({
  label,
  helper,
  error,
  required,
  size = "md",
  className,
  children,
}: ShellProps & {
  className?: string | undefined;
  children: (a11y: {
    id: string;
    "aria-invalid": true | undefined;
    "aria-describedby": string | undefined;
  }) => ReactNode;
}) {
  const id = useId();
  const descId = `${id}-desc`;
  const text = error ?? helper;
  return (
    <div className={cn("flex flex-col gap-gutter-xs", className)}>
      <label
        htmlFor={id}
        className={cn("text-on-surface", size === "lg" ? "text-label-lg" : "text-label-sm")}
      >
        {label}
        {required ? (
          <span aria-hidden="true" className="ml-gutter-xs text-error">
            {"*"}
          </span>
        ) : null}
      </label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": text ? descId : undefined,
      })}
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

type FieldProps = ShellProps & Omit<ComponentProps<typeof Input>, "id" | "size">;

/** Label + Input + helper/error text, with aria-invalid and aria-describedby wired. */
export function Field({ label, helper, error, required, size, className, ...props }: FieldProps) {
  return (
    <FieldShell
      label={label}
      helper={helper}
      error={error}
      required={required}
      size={size}
      className={className}
    >
      {(a11y) => <Input {...a11y} size={size} required={required} {...props} />}
    </FieldShell>
  );
}
