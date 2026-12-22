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
        "m-0 inline-flex h-10 min-w-0 items-center gap-0.5 rounded-lg border border-outline-variant bg-surface-container-low p-0.75",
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
          className="h-8 rounded-md px-gutter-lg font-label text-label-lg text-on-surface-variant transition-colors duration-state-change hover:text-on-surface disabled:opacity-50 aria-pressed:bg-surface-container-lowest aria-pressed:text-on-surface aria-pressed:shadow-panel aria-pressed:ring-1 aria-pressed:ring-outline-variant"
        >
          {o.label}
        </button>
      ))}
    </fieldset>
  );
}
