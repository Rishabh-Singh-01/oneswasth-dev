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

type FieldProps = {
  label: string;
  helper?: string;
  error?: string;
} & Omit<ComponentProps<"input">, "id">;

/** Label + Input + helper/error text, with aria-invalid and aria-describedby wired. */
export function Field({ label, helper, error, className, ...props }: FieldProps) {
  const id = useId();
  const descId = `${id}-desc`;
  const text: ReactNode = error ?? helper;
  return (
    <div className={cn("flex flex-col gap-gutter-xs", className)}>
      <label htmlFor={id} className="text-label-lg">
        {label}
      </label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={text ? descId : undefined}
        {...props}
      />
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
