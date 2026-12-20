import { cn } from "../../lib/utils";

type Option<T extends string> = { value: T; label: string };

type SegmentedControlProps<T extends string> = {
  options: readonly Option<T>[];
  value: T;
  onValueChange: (value: T) => void;
  /** Accessible name of the group (translated by the caller). */
  label: string;
  disabled?: boolean;
  className?: string;
};

/** A small toggle for 2–3 mutually exclusive choices (e.g. the language). */
export function SegmentedControl<T extends string>({
  options,
  value,
  onValueChange,
  label,
  disabled,
  className,
}: SegmentedControlProps<T>) {
  return (
    <fieldset
      className={cn(
        "m-0 inline-flex min-w-0 gap-gutter-xs rounded-lg border border-outline-variant bg-surface-container-low p-gutter-xs",
        className,
      )}
    >
      <legend className="sr-only">{label}</legend>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          disabled={disabled}
          onClick={() => onValueChange(o.value)}
          className="rounded px-gutter-md py-gutter-xs font-label text-label-sm text-on-surface-variant transition-colors duration-state-change hover:text-on-surface disabled:opacity-50 aria-pressed:bg-surface-container-lowest aria-pressed:text-primary aria-pressed:shadow-sm"
        >
          {o.label}
        </button>
      ))}
    </fieldset>
  );
}
