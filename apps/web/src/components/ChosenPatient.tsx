import { Avatar } from "./ui/avatar";
import { Button } from "./ui/button";

type ChosenPatientProps = {
  name: string;
  /** The translated word above the name. */
  label: string;
  /** Left out when the patient is fixed. */
  change?: { label: string; onClick: () => void } | undefined;
};

/** Who a form is about, once chosen. */
export function ChosenPatient({ name, label, change }: ChosenPatientProps) {
  return (
    <div className="flex items-center gap-gutter-md rounded-lg border border-outline-variant bg-surface-container-low px-gutter-md py-gutter-sm">
      <Avatar name={name} size="sm" tone="soft" />
      <p className="min-w-0 flex-1">
        <span className="block text-body-sm text-on-surface-variant">{label}</span>
        <span className="block font-semibold wrap-break-word">{name}</span>
      </p>
      {change ? (
        <Button variant="ghost" size="xs" onClick={change.onClick}>
          {change.label}
        </Button>
      ) : null}
    </div>
  );
}
