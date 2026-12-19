import { type ComponentProps, type ReactNode, useId } from "react";
import { cn } from "../../lib/utils";

/** @public Base primitive; also used directly by P1 forms. */
export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-10 w-full rounded-base border border-outline-variant bg-surface-container-lowest px-gutter-md text-body-md text-on-surface placeholder:text-outline transition-colors duration-(--duration-state) hover:border-outline focus-visible:border-primary-container aria-[invalid=true]:border-error disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

type ShellProps = { label: string; helper?: string | undefined; error?: string | undefined };

/**
 * The frame shared by every form field: label, the control, and helper/error text. `children`
 * renders the control and receives the props that wire it to the label and the text
 * (`id`, `aria-invalid`, `aria-describedby`).
 */
export function FieldShell({
  label,
  helper,
  error,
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
      <label htmlFor={id} className="text-label-lg">
        {label}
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

type FieldProps = ShellProps & Omit<ComponentProps<"input">, "id">;

/** Label + Input + helper/error text, with aria-invalid and aria-describedby wired. */
export function Field({ label, helper, error, className, ...props }: FieldProps) {
  return (
    <FieldShell label={label} helper={helper} error={error} className={className}>
      {(a11y) => <Input {...a11y} {...props} />}
    </FieldShell>
  );
}
