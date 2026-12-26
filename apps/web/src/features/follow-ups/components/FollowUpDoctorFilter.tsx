import { useTranslation } from "react-i18next";
import { Select } from "../../../components/ui/select";
import type { DoctorChoice } from "../follow-up-form";

/** Every doctor's follow-ups, one's, or those nobody has taken. */
export function FollowUpDoctorFilter({
  doctors,
  value,
  onChange,
}: {
  doctors: readonly DoctorChoice[];
  /** Empty: everyone; `unassigned`. */
  value: string;
  onChange: (doctorId: string) => void;
}) {
  const { t } = useTranslation("followUps");
  return (
    <Select
      aria-label={t("filter.doctor")}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-8.5 w-48"
    >
      <option value="">{t("filter.all")}</option>
      <option value="unassigned">{t("filter.unassigned")}</option>
      {doctors.map((d) => (
        <option key={d.doctorId} value={d.doctorId}>
          {d.fullName}
        </option>
      ))}
    </Select>
  );
}
