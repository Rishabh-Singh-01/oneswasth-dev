import { type ComponentProps, type ReactNode, useId } from "react";
import { cn } from "../../lib/utils";
import { Input } from "./input";

type ShellProps = {
  label: string;
  helper?: string | undefined;
  error?: string | undefined;
  /** Shows the required marker after the label. */
  required?: boolean | undefined;
  /** The translated word "optional": shown muted after the label, in brackets. */
  optionalLabel?: string | undefined;
  /** A small action at the right of the label row, e.g. "Forgot password?". */
  labelAction?: ReactNode;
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
  optionalLabel,
  labelAction,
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
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <div className="flex items-center justify-between gap-gutter-sm">
        <label htmlFor={id} className="text-label-lg text-on-surface">
          {label}
          {optionalLabel ? (
            <span className="ml-gutter-xs font-normal text-on-surface-variant">
              {`(${optionalLabel})`}
            </span>
          ) : null}
          {required ? (
            <span aria-hidden="true" className="ml-0.5 text-error">
              {"*"}
            </span>
          ) : null}
        </label>
        {labelAction}
      </div>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": text ? descId : undefined,
      })}
      {text ? (
        <p
          id={descId}
          className={cn(
            "text-label-sm font-normal",
            error ? "text-error" : "text-on-surface-variant",
          )}
        >
          {text}
        </p>
      ) : null}
    </div>
  );
}

type FieldProps = ShellProps & Omit<ComponentProps<typeof Input>, "id">;

/** Label + Input + helper/error text, with aria-invalid and aria-describedby wired. */
export function Field({
  label,
  helper,
  error,
  required,
  optionalLabel,
  className,
  ...props
}: FieldProps) {
  return (
    <FieldShell
      label={label}
      helper={helper}
      error={error}
      required={required}
      optionalLabel={optionalLabel}
      className={className}
    >
      {(a11y) => <Input {...a11y} required={required} {...props} />}
    </FieldShell>
  );
}
