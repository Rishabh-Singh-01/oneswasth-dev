import { useTranslation } from "react-i18next";
import { Select } from "../../../components/ui/select";
import type { BookableDoctor } from "../use-slot-choice";

/** Shows every doctor's appointments, or one's. */
export function DoctorFilter({
  doctors,
  value,
  onChange,
}: {
  doctors: readonly BookableDoctor[];
  /** Empty: every doctor. */
  value: string;
  onChange: (doctorId: string) => void;
}) {
  const { t } = useTranslation("appointments");
  return (
    <Select
      aria-label={t("filter.doctor")}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-8.5 w-48"
    >
      <option value="">{t("filter.all")}</option>
      {doctors.map((d) => (
        <option key={d.doctorId} value={d.doctorId}>
          {d.fullName}
        </option>
      ))}
    </Select>
  );
}
