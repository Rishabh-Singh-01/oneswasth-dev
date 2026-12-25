import { Availability, type DoctorAvailability } from "@oneswasth/shared";
import { useTranslation } from "react-i18next";
import { Select } from "../../../components/ui/select";
import { useAvailabilityAction } from "../use-availability-action";

/** Sets a doctor's availability at once. It keeps showing the saved value until the API agrees. */
export function AvailabilitySelect({
  availability,
  doctorName,
  label: ownLabel,
}: {
  availability: DoctorAvailability;
  /** Names the control when several doctors are on screen. */
  doctorName?: string;
  /** Default: "Availability". */
  label?: string;
}) {
  const { t } = useTranslation("queue");
  const action = useAvailabilityAction(availability);
  const label = ownLabel ?? t("availability.label");
  return (
    <div className="flex items-center gap-gutter-sm text-body-sm text-on-surface-variant">
      <span aria-hidden="true">{label}</span>
      <Select
        className="h-8.5 w-52 py-0 text-label-lg"
        aria-label={doctorName ? t("availability.labelFor", { name: doctorName }) : label}
        value={availability.status}
        disabled={action.disabled}
        onChange={(e) => action.set(Availability.parse(e.target.value))}
      >
        {Availability.options.map((status) => (
          <option key={status} value={status}>
            {t(`availability.${status}`)}
          </option>
        ))}
      </Select>
    </div>
  );
}
