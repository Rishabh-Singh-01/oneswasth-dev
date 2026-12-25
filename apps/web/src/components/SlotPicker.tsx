import { useId } from "react";

type SlotPickerProps = {
  legend: string;
  slots: readonly { value: string; label: string }[];
  /** Empty: none is chosen. */
  value: string;
  onChange: (value: string) => void;
  helper?: string | undefined;
  error?: string | undefined;
};

/** The free times of a day as chips. Each is a native radio, so the arrow keys move between them. */
export function SlotPicker({ legend, slots, value, onChange, helper, error }: SlotPickerProps) {
  const id = useId();
  return (
    <fieldset aria-describedby={error || helper ? `${id}-text` : undefined} className="min-w-0">
      <legend className="mb-1.5 text-label-lg text-on-surface">
        {legend}
        <span aria-hidden="true" className="ml-0.5 text-error">
          {"*"}
        </span>
      </legend>
      <div className="flex max-h-44 flex-wrap gap-gutter-sm overflow-y-auto p-0.5">
        {slots.map((slot) => (
          <label
            key={slot.value}
            className="cursor-pointer rounded-lg border border-outline-variant bg-surface-container-lowest px-gutter-md py-1.5 font-label text-label-lg text-on-surface transition-colors duration-state-change tabular hover:bg-surface-container-low has-checked:border-primary has-checked:bg-primary-container has-checked:text-on-primary-container has-focus-visible:outline-2 has-focus-visible:outline-primary has-focus-visible:outline-offset-1"
          >
            <input
              type="radio"
              name={id}
              value={slot.value}
              checked={slot.value === value}
              onChange={() => onChange(slot.value)}
              className="sr-only"
            />
            {slot.label}
          </label>
        ))}
      </div>
      {error || helper ? (
        <p
          id={`${id}-text`}
          className={
            error
              ? "mt-1.5 text-label-sm font-normal text-error"
              : "mt-1.5 text-label-sm font-normal text-on-surface-variant"
          }
        >
          {error ?? helper}
        </p>
      ) : null}
    </fieldset>
  );
}
